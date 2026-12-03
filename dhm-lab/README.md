# DHM Lab

Abra [dist/DHM-Lab.html](dist/DHM-Lab.html) em um navegador atual e clique em **Enviar para Bob**. O arquivo inclui os cinco capítulos, CSS, JavaScript, Worker e quatro amostras reduzidas com dados brutos. A sessão X é mantida ao navegar ou mudar de modo.

## Apresentar em cinco minutos

| Tempo previsto | Clique | Evidência na tela |
|---|---|---|
| 75 s | Enviar para Bob | D1 mostra as duas contas que chegam a 2. Em X, Alice envia “Álgebra 🔐”, o canal mostra a cifra e Bob lê o texto. |
| 75 s | Logaritmo discreto | O exercício independente encontra x=7 por busca e BSGS. A colisão ocorre em i=1 e j=2. |
| 55 s | Parâmetros | Compare os ciclos módulo 13 e alterne a base. X e X-fraco usam o mesmo primo. |
| 55 s | Pré-computação | Cinco alvos em D1 custam 30 ou 10 multiplicações. A preparação custa 5 e a economia é 20. |
| 40 s | Autenticação | Alice/Bob e Clara/Davi estabelecem duas trocas legítimas. As perspectivas mostram igualdade do segredo em cada par e ausência de verificação de identidade. |

## Executar e verificar

Para abrir a versão modular com um servidor local, execute na raiz:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Abra [a aplicação modular](http://127.0.0.1:8000/src/index.html). Esse endereço também é a alternativa para navegadores que restringem Web Crypto ou Worker em arquivos locais. O modo Laboratório inclui envio nas duas direções, nova sessão, registro público, G1–G4, medições reduzidas, teste em R e importação/exportação JSON e CSV. Se o Worker ficar indisponível, os exercícios pequenos e as amostras identificadas continuam acessíveis. Os limites e o orçamento usados em cada execução constam do manifesto.

Ambiente de validação em 03/12/2026 com Node 24.22.0 e npm 11.19.1. O empacotador local em Node reúne os módulos do projeto sem instalação de dependências.

```sh
export npm_config_cache="$PWD/.npm"
npm run build
DHM_TEST_HTML=dist/DHM-Lab.html npm test
npm run smoke
```

A suíte passou nos 38 testes, incluindo os cinco smokes. O teste do HTML entregue executou os controles com um adaptador de DOM em Node e o código incorporado do Worker em uma thread separada. Verificou envio em X, percurso, alternância de modos, privacidade, importação, exportação, cancelamento e reutilização de cache. A entrada modular também passou pelo envio em X e pelo teste de alternativas sem Worker ou Web Crypto. A execução visual no Chrome do Windows via WSL e a abertura da porta 8000 foram bloqueadas pelo ambiente. Em memória, o handler HTTP padrão devolveu os bytes esperados em todas as 22 rotas locais verificadas. A duração de 300 s é a distribuição do roteiro. O ensaio no projetor e o teste visual em navegador continuam pendentes.

## Usar o núcleo

Exemplo de sessão local em um módulo JavaScript executado na raiz do projeto.

```js
import { presets } from './src/presets.js'
import { createSession, sendMessage, publicSnapshot, closeSession } from './src/dhm.js'

const session = await createSession(presets.X)
const { received } = await sendMessage(session, 'A>B', 'Álgebra 🔐')
const record = publicSnapshot(session)
console.log(received, record.packets[0].ciphertextTagHex)
closeSession(session)
```

Por padrão, ambos os expoentes são sorteados por rejeição. O segundo argumento pode receber `demoExponents.X` para a apresentação. Cada criação sorteia ID e salt novos. Para acompanhar a troca em etapas, use `configureSession` e `establish`. O observador consulta uma cópia dos dados do seu papel por `observe(session, 'A')` ou `'B'`. A tarefa matemática usa parâmetros e alvo públicos. O controlador pode construir sua mensagem clonável com `makeDlpJob`.

| Arquivo | Responsabilidade |
|---|---|
| `src/math.js` | Aritmética BigInt, validação de ordem e pertinência, fatoração, geração por rejeição, contagem binária e traços. |
| `src/presets.js` | D1, D2a, D2b, X, X-fraco, oito grupos de E1 e o literal integral de R. |
| `src/dhm.js` | Estados dos participantes, fixtures de apresentação, quatro potências independentes, sessões, pacotes, observador e projeção pública por campos permitidos. |
| `src/crypto.js` | Transcrições v1/v2, segredo de largura fixa, HKDF-SHA-256, AES-128-GCM, AAD, chaves direcionais e reservas de nonce. |
| `src/attacks.js` | Busca incremental e BSGS sobre resíduos, verificação posterior, interrupção, cache de demonstração e contrato de tarefa de DLP. |
| `src/metrics.js` | Contadores por fase, unidade temporal e composição de custos. |
| `src/experiments.js` | E1–E4, aquecimento, repetições, alternância das estratégias, agregação e verificação da amortização. |
| `src/results.js` | Validação e persistência local dos manifestos v1 em JSON e CSV. |
| `fixtures/scientific-v1.json` | Listas privadas do controlador de benchmarks com a semente e os pares de expoentes congelados. |
| `tests/{math,session,dlp,experiments,presentation,smoke}.test.js` | Testes de unidade, casos adversos, integração e demonstrações reduzidas. |
| `package.json`, `package-lock.json`, `.gitignore` | Comandos, versão do núcleo e exclusões de dependências, caches e artefatos locais. |

Os três documentos em `docs/` e as diretrizes em `AGENTS.md` são a referência aprovada. As decisões de integração e a convenção v2 estão neste README.

## Sessões e métricas

A criação de sessão só chega a `ready` após a igualdade dos dois segredos e as duas derivações independentes. Cada papel usa sua própria CryptoKey por direção com a permissão correspondente. A reserva do contador de 96 bits precede a chamada assíncrona a `encrypt` e continua consumida em caso de erro. A identidade da sessão também conserva a reserva entre derivações repetidas. A capacidade é de 20 mensagens por sessão e 4.096 bytes UTF-8 por mensagem. A exportação pública contém os parâmetros, a política, os valores públicos, o salt, o estado e os pacotes autenticados. O modelo de privacidade é lógico e local ao processo.

`powMod` retorna BigInt. Ao receber opções, retorna também contagens e traço. `square` já faz parte de `mul`. Grupos personalizados aceitam primos de até 40 bits. O ciclo visual admite 100 elementos e os traços admitem 200 passos. A busca tem orçamento máximo de um milhão de multiplicações e o BSGS admite 150 mil entradas. Uma tabela completa guarda preparação e fator sob uma identificação de versão, grupo, base, ordem e tamanho. Cada lote possui suas próprias tabelas.

O prazo padrão é de 10 s por tarefa e 120 s por lote, com até 100 sessões. `shouldCancel` é consultado nos laços. No mesmo thread, um evento JavaScript aguarda o próximo ponto de retorno ao loop de eventos. O encerramento preemptivo do Worker pertence à Fase 5. Custos de verificação posterior, de cifragem e de geração das instâncias ficam fora da medição do DLP.

## Experimentos e arquivos de dados

`runExperiment(estudo, opções)` produz `{manifest, history}`. E1 usa 12 pares por grupo. E2 usa 30 por subgrupo. E3 usa 30 por política e preserva o domínio completo de Bob. E4 cria 30 sessões X e usa os mesmos alvos na mesma ordem em cada estratégia. O padrão inclui um aquecimento descartado e três repetições. Para uma integração pequena, por exemplo, use `runExperiment('E4', {count: 2, repetitions: 1})`. A redução toma o prefixo predefinido. O BSGS de 36 bits em E1 depende de calibração explícita por `allow36`. Em 40 bits, E1 mede as potências legítimas.

As 246 instâncias estão congeladas em `scientific-v1.json`. Para reproduzir cada expoente, calcule SHA-256 sobre o UTF-8 de `DHM-LAB/fixtures/v1/<estudo>/<grupo>/<política>/<índice>/<papel>/<tentativa>`. O índice inicia em 1, o papel é `a` ou `b` e a tentativa inicia em 0. Para o domínio 1..L, tome os bits baixos do digest em big-endian, em quantidade igual a bitlen(L−1). Se o inteiro for menor que L, some 1. Caso contrário, incremente a tentativa. O teste regenera todas as amostras e verifica o SHA-256 do arquivo integral, `1878277c1fc7b50a93c698a42fcff3470099e4a90984812c90dadd22d93f9227`.

Os tempos usam `performance.now()`. Cada linha identifica fase, repetição, escopo e tamanho do lote temporal. Potências e DLP de ordem até 2.048 admitem agrupamento de chamadas rápidas. O tempo e as operações referem-se a uma chamada. Em E1, a linha de uma potência está incluída na de quatro. Em E4, as linhas de preparação e consulta são disjuntas. `summarize` calcula a mediana e os extremos das repetições por instância e depois resume essas medianas. `amortization` calcula os prefixos 1, 5, 10, 20 e 30 presentes, preserva a média como fração e verifica a identidade em multiplicações. O manifesto identifica runtime, data, versão e ambiente. O controlador pode informar SO e CPU conhecidos por `environment`.

`exportJSON`, `exportCSV`, `importJSON` e `importCSV` operam em memória. No CSV, cada linha contém cabeçalho do manifesto, campos da execução e métricas achatadas. Ambiente e configuração são células JSON. A ausência usa célula vazia ou `null` em JSON. Contadores e inteiros matemáticos usam decimal canônico. A importação valida versão, tamanho, esquema, fases, instâncias, grupos, tipos e coerência de estados. O limite é de 10 MiB e 20 mil linhas. O leitor devolve um novo manifesto com origem de arquivo importado. `exportPublicSession` é a saída separada do canal público.

## Evidência da execução

| Verificação local | Resultado observado |
|---|---|
| Suíte completa | 38 testes aprovados, 0 falhas, 0 ignorados e 0 cancelados. |
| Smoke parcial da sessão X | A=4204301, B=10502970, ambos os segredos iguais a 7522834. Bob decriptou “Álgebra 🔐”. O canal registrou um pacote. |
| Smokes E1, E2, E3 e E4 | Respectivamente 2, 4, 4 e 2 instâncias. Os manifestos de 14, 12, 4 e 7 linhas passaram pelo ciclo de exportação e importação JSON e CSV. |
| Amortização em X | Com dois alvos, 2.242 multiplicações independentes e 1.517 com reutilização. P=725. Em cinco alvos, a economia foi de 2.900 nas três repetições testadas. |
| Matemática e protocolo | Ordens dos presets, 566 pares de expoentes de D1/D2a/D2b, todos os representantes de DLP desses grupos e de X-fraco, casos degenerados, HKDF oficial e pacotes canônicos nas duas direções. |
| Falhas exercitadas | Entradas inválidas, AAD/chave/tag adulterados, duplicatas, corrida por capacidade, falha após reserva de nonce, sessão encerrada durante derivação, tempo esgotado, cache incompatível, cancelamento e importação inválida. |

O primo de R foi transcrito do apêndice A.1 e conferido com o digest de uma avaliação independente da fórmula da RFC em Python, com precisão decimal de 700 dígitos. A troca DHM em R passou com expoentes aleatórios. HKDF passou pelo vetor SHA-256 de 42 bytes. As fixtures de pacotes v1 foram calculadas separadamente com as primitivas nativas `hkdfSync` e `createCipheriv` para a comparação nos testes. [RFC 7919, A.1](https://www.rfc-editor.org/rfc/rfc7919.html#appendix-A.1) · [RFC 5869, A.1](https://www.rfc-editor.org/rfc/rfc5869.html#appendix-A.1)

Os comandos de inspeção incluíram `rg --files --hidden -g '!.git'`, `node -v`, `npm -v` e a leitura integral dos documentos. `git status --short` informou que o diretório não era reconhecido como repositório. O lockfile foi gerado com `npm install --package-lock-only --offline --ignore-scripts --no-audit --no-fund --logs-max=0`. Foram executados os testes por bloco com `node --test --test-isolation=none`, a instalação offline, a suíte completa e o smoke pelos comandos acima.

## Consolidação para a apresentação

As novas sessões usam a convenção v2. A transcrição canônica completa T tem o domínio `DHM-LAB/v2`. O contexto HKDF é o UTF-8 do array JSON `["DHM-LAB/key/v2", hex(SHA-256(UTF8(T))), direção]`. O AAD usa `DHM-LAB/msg/v2`, T, direção e sequência. Salt, largura fixa de S, chaves direcionais não extraíveis e nonces de 96 bits seguem o contrato. O vetor independente em R usa as APIs nativas de hash, HKDF e AES-GCM do Node para conferir a saída Web Crypto nas duas direções. Os vetores de regressão v1 continuam ativos. Os identificadores do observador usam o ID da sessão.

`src/index.html`, `styles.css` e `app.js` compõem a interface. Os exercícios fixos estão em `lessons.js`. `laboratory.js` e `charts.js` apresentam resultados e controles de arquivos. `worker.js` e `worker-client.js` executam e encerram tarefas identificadas. O controlador conserva as linhas recebidas, marca as restantes como pendentes com motivo e métricas nulas, e ignora respostas de tarefas anteriores.

Os quatro arquivos em `results/demo/` são integrações reduzidas medidas localmente com uma repetição após aquecimento. E1, E2, E3 e E4 têm respectivamente 42, 12, 4 e 16 linhas. O gráfico identifica a origem e a unidade. A tabela permite consultar dados ausentes e zeros medidos. A coleta definitiva continua reservada à Fase 7.

O percurso desta entrega segue o escopo de apresentação autorizado. O DLP usa exercícios predefinidos e o capítulo de autenticação usa duas trocas legítimas independentes. O projeto visual de 2026 permanece referência para a auditoria de compatibilidade, acessibilidade, legibilidade e tempo em equipamento real.
