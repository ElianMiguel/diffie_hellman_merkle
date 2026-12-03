# DHM Lab — Fase 1: projeto matemático e experimental

**Versão:** 1.1 — consolidação de 03/12/2026  
**Estado:** escopo aprovado; implementação e benchmarks pendentes.  
**Uso:** documento normativo de requisitos científicos para as fases seguintes. Leia junto com `02_PROJETO_VISUAL_INTERATIVO.md` e `03_ESPECIFICACAO_TECNICA.md`. Alterações que afetem conclusões, métricas ou escopo devem ser registradas, não decididas silenciosamente pelo implementador.

## 1. Propósito e escopo

Laboratório web de graduação em Álgebra e Criptografia, complementar ao relatório sobre Troca de Chaves Diffie-Hellman-Merkle (DHM) e Problema do Logaritmo Discreto. Ensinar como se estabelece um segredo, como ele é utilizado para cifrar mensagens, quais hipóteses sustentam a segurança, como parâmetros fracos e pré-computação afetam os ataques estudados, e por que autenticação importa.

Narrativa única: **estabelecer → comunicar → investigar → modificar → reaproveitar → interferir**. Em cada experimento, introduzir primeiro um caso pequeno compreensível à mão; depois investigar a mesma ideia no sistema de comunicação. Um único núcleo computacional atende ambos os níveis. A turma deve poder sugerir uma mensagem ou parâmetros didáticos e observar resultados reais.

Decisões aprovadas: exponenciação rápida, busca exaustiva e BSGS; DHM + HKDF + AES-GCM; cinco experimentos, inclusive MITM simplificado; apresentação computacional de até 5 minutos; HTML/CSS/JavaScript, preferencialmente offline; projeto aqui, implementação no Codex. Não desenvolver contas, rede real, banco de dados, TLS completo, certificados, ECDH, NFS ou ataque Logjam. Pohlig–Hellman, Pollard rho e index calculus apenas como contexto teórico. Não é software criptográfico para produção.

## 2. Modelo de comunicação

Alice e Bob têm estados privados independentes. Eva passiva recebe apenas registros públicos, sem referência aos estados privados, chaves ou texto original. Eva ativa existe apenas no experimento V, no canal simulado. O observador didático pode revelar informações privadas, mas isso não as transfere a Eva. Tudo acontece localmente no navegador; não há isolamento de segurança real entre dispositivos. Nenhum segredo ou dado pessoal real deve ser utilizado.

Uma sessão contém: identificador, parâmetros públicos, valores públicos A e B, salt, contexto público, mensagens cifradas (direção, número de sequência, nonce, dados associados e ciphertext/tag), estado da sessão. Estados de Alice/Bob contêm seus expoentes, segredo e chaves; mensagens originais ficam em suas respectivas perspectivas. O histórico de Eva mantém somente registros públicos e, após ataque bem-sucedido, os dados por ela recuperados. Sessões novas geram expoentes e salt novos, salvo casos determinísticos explicitamente identificados. A troca de parâmetros cria nova sessão e não altera sessões antigas.

## 3. Matemática e protocolo

Seja p primo, F_p^× cíclico de ordem p−1. Escolher g em F_p^×, n=ord(g)≥2; G=<g>, n divide p−1. g gera G, não necessariamente todo F_p^×. Escolher a,b em {1,...,n−1}, uniformemente por rejeição com `crypto.getRandomValues` em sessões aleatórias; escolha manual e amostras reproduzíveis são apenas didáticas. A=g^a mod p, B=g^b mod p; Alice obtém S_A=B^a mod p e Bob S_B=A^b mod p; ambos iguais a S=g^(ab) mod p. n pode ser composto, logo S=1 pode ocorrer mesmo com expoentes não nulos: identificar e sinalizar como configuração degenerada, sem esconder o fenômeno nos casos fracos.

Validar p, 1<g<p, ordem exata (g^n=1 e g^(n/r)≠1 para todo divisor primo r de n), expoentes e pertinência de valores públicos ao subgrupo (1≤Y<p e Y^n=1). Para sessões normais não aceitar Y=1; a escolha de expoentes não nulos módulo n já o exclui. DLP aceita Y=1 para testar x=0. Em modo fraco deliberado, explicar riscos; nunca confundir validade algébrica com segurança. Para ffdhe2048 usar parâmetros conhecidos e validados da RFC 7919, sem fatoração genérica de p−1. Para entradas personalizadas, restringir inicialmente p a no máximo 40 bits, com cálculo/validação de ordem limitado e fora das medições. Não aceitar ordem declarada sem validação.

### 3.1. Uso do segredo

DHM produz um segredo, não cifra mensagens. Implementar DHM por BigInt; usar Web Crypto API para HKDF-SHA-256 e AES-128-GCM, sem implementar primitivas próprias. Codificar S em bytes big-endian de comprimento fixo ceil(bitlen(p)/8). Salt público de 32 bytes por sessão. Contexto HKDF determinístico e não ambíguo, com identificação/versão do laboratório, transcrição pública (id, p,g,n,A,B) e rótulo de direção; especificar serialização canônica na Fase 3. Derivar duas chaves distintas, uma por direção. Mensagens UTF-8, nonce de 96 bits único sob cada chave (contador por direção, iniciar em zero, impedir overflow/reuso), tag de 128 bits; autenticar metadados de sessão, direção e sequência como AAD. Não reutilizar chaves/contadores em uma nova sessão; em caso determinístico de benchmark, não repetir criptografia com a mesma chave/nonce fora de vetores de teste isolados. Mostrar salt, nonce, tag e contexto em detalhes técnicos; não exigir que a turma aprenda AES ou HKDF internamente.

Cada participante deriva sua chave a partir do próprio segredo e sua visão da transcrição. Eva recupera S somente pelo resultado do algoritmo e usa a transcrição pública para derivar as chaves e verificar/decriptar o ciphertext. Sucesso de recuperação da mensagem requer operação AES-GCM bem-sucedida; verificação independente de igualdade pode ser feita pelo controlador de teste, nunca como atalho de Eva. AES-GCM autentica dados sob uma chave, não a identidade do interlocutor. Chave AES de 128 bits não torna um segredo fraco equivalente a 128 bits de segurança.

## 4. Parâmetros

| Identificação | p | g | n | Uso |
|---|---:|---:|---:|---|
| D1 | 23 | 5 | 22 | DHM e DLP passo a passo |
| D2a | 13 | 2 | 12 | Grupo completo |
| D2b | 13 | 3 | 3 | Subgrupo próprio |
| X | 16779809 | 6516363 | 524369 | Sessão experimental principal |
| X-fraco | 16779809 | 3101944 | 32 | Mesmo corpo, ordem pequena |
| R | RFC 7919 ffdhe2048 | 2 | (p−1)/2 | Referência prática, não alvo de ataques completos |

D1: a=6,b=15; A=8,B=19,S=2. BSGS m=5, colisão i=j=1 para A=8. D2b: <3>={1,3,9}; o retorno a 1 não é um quarto elemento. X: p−1=32×524369; p tem 25 bits, n tem 20; X-fraco n=32. A razão entre as ordens é 16386,53125. m_X=725, m_fraco=6. Todos os primos pequenos e experimentais e ordens acima foram conferidos por SymPy nesta consolidação; R é referência normativa, ainda deve ser testado no núcleo.

Família de primos seguros para E1 (p=2q+1, q primo, g=4, n=q):

| Bits de p | p | q | Execução planejada |
|---:|---:|---:|---|
| 12 | 2063 | 1031 | Todos |
| 16 | 32843 | 16421 | Todos |
| 20 | 524387 | 262193 | Todos |
| 24 | 8389163 | 4194581 | Exponenciação e BSGS |
| 28 | 134217827 | 67108913 | Exponenciação e BSGS |
| 32 | 2147483783 | 1073741891 | Exponenciação e BSGS |
| 36 | 34359739319 | 17179869659 | Exponenciação e BSGS, se benchmark permitir |
| 40 | 549755815199 | 274877907599 | Exponenciação; ataques apenas referência teórica |

Todos os p e q da família foram verificados primos e 4^q mod p=1, 4≠1, portanto ord(4)=q. Usar bitlen(n) para indicar o tamanho da ordem e log2(n) para gráficos contínuos, não confundir com bitlen(p). Escalas: didática (5–12 bits de p, admitindo p=13 de 4 bits para subgrupos), experimental (16–36 bits), 40 bits para contexto/limites; referência ffdhe2048 (p de 2048 bits, n de 2047 bits). Usar expoentes uniformes no intervalo inteiro do subgrupo para R; não afirmar que isso reproduz TLS. O valor de p vem da RFC, apêndice A.1. Não confundir comprimento de p com bits de segurança.

## 5. Algoritmos e convenções

Exponenciação binária iterativa com quadraturas sucessivas, sem materializar g^a inteiro; contar cada multiplicação modular efetiva, inclusive quadratura. Especificar variante exata na Fase 3 e validar contagens contra traços. O(log n) operações de grupo, O(1) elementos auxiliares quando sem traço.

Busca exaustiva incremental: começar em 1=g^0, comparar, atualizar pela multiplicação por g até encontrar Y ou esgotar o domínio. Retornar representante x em [0,n−1]. Para x, custo exato x multiplicações e x+1 comparações na busca padrão. Para política restrita conhecida, usar a faixa declarada e registrar o orçamento; não entregar o expoente a Eva. O(n) operações no pior caso, O(1) elementos auxiliares.

BSGS: m=ceil(sqrt(n)) calculado com inteiros; tabela g^j→j para 0≤j<m; calcular g^m incrementalmente, uma inversão para obter fator g^(−m); para i=0,...,ceil(n/m)−1 consultar Y(g^(−m))^i e atualizar apenas quando necessário. Colisão dá x=im+j, verificar 0≤x<n e g^x=Y. Pré-computação: exatamente m multiplicações e 1 inversão com esta convenção; consultas e inserções separadas. Resolução: i multiplicações de atualização e i+1 consultas em caso de sucesso. O(sqrt(n)) operações de grupo e elementos armazenados (consultas eficientes). Tabela com chave (p,g,n,m), não reutilizar para outro grupo/base/tamanho. Incluir fator e tabela em P. Verificações pós-algoritmo excluídas do custo DLP e registradas separadamente. Traços limitados; nenhum custo de renderização dentro do cronômetro.

DLP: dado (g,A), recuperar a mod n. CDH: dados (g,A,B), obter g^(ab). Um expoente congruente a a módulo n basta para obter S=B^a; resolver DLP é suficiente para resolver CDH, equivalência geral desconhecida. DDH, se mencionado, é problema distinto de decisão; não necessário implementar. As complexidades não são limites inferiores do DLP, não são complexidades de bits e não representam todos os ataques possíveis. Fatoração da ordem pode favorecer Pohlig–Hellman; NFS explora estrutura de corpos finitos. Não concluir segurança prática a partir de BSGS ou força bruta isoladamente.

## 6. Experimentos e sequência pedagógica

### I — Do segredo à comunicação privada
- I-A: D1; passos públicos, expoentes privados, cálculos A,B,S_A,S_B e demonstração da igualdade; observador versus Eva. Exibir traço binário opcional.
- I-B: X; criar sessão, enviar mensagem digitada ou predefinida, exibir ciphertext efetivo observado por Eva e texto recuperado por Bob. Expandir fluxo DHM→HKDF→AES. Salvar sessão pública para II.
- I-C: R; executar troca e comunicação reais localmente; números resumidos e expansíveis. Sem tentar ataques completos. Mostrar que o mecanismo é o mesmo em outra escala.
- Resultado: o segredo não atravessa o canal; a comunicação depende de chaves derivadas. Transição: como Eva consegue descobrir o conteúdo?

### II — Recuperando o segredo
- II-A: D1; busca incremental e BSGS com tabela e colisão, passo a passo. Mostrar custo legítimo por exponenciação e quatro exponenciações do protocolo.
- II-B: recuperar a mod n do A da sessão X anterior usando somente dados públicos; comparar algoritmos sobre o mesmo alvo; derivar S e chaves e recuperar mensagem via AES-GCM.
- II-C: E1, crescimento em família de ordens; gráfico de operações medido versus funções de referência log2(n), sqrt(n), n; incluir tempos e armazenamento em detalhes. R somente teoria dos algoritmos de ataque, sem extrapolar tempo fictício.
- Resultado: assimetria dos algoritmos estudados e compromisso tempo/memória. Transição: basta aumentar p?

### III — Influência dos parâmetros
- III-A: D2a/D2b, visualizar potências, ordem, periodicidade e expoentes equivalentes módulo n.
- III-B/E2: X versus X-fraco, p fixo; novas sessões para cada base, comparar ataques. Explicar que ambos são didaticamente fracos, mas têm espaços de busca muito diferentes; n composto pode causar segredo degenerado.
- III-C/E3: X fixo, a uniforme em 1..524368 versus 1..255; b permanece uniforme completo; Eva conhece o domínio da política, não a amostra. Comparar custos da busca incremental; opcionalmente mostrar BSGS padrão sem confundir domínio reduzido e algoritmo adaptado.
- III-D: explicar influência de p, n, fatoração da ordem e distribuição dos expoentes; não implementar Pohlig–Hellman. Resultado: tamanho do primo não basta. Transição: e se o grupo for reutilizado?

### IV — Pré-computação e sessões
- IV-A: D1, evidenciar que tabela baby steps e fator não dependem do alvo Y.
- IV-B/E4: gerar 30 sessões X com novos expoentes e salt; preservar histórico público. Comparar ataques independentes (reconstruir tabela) e reutilizados (construir uma vez) sobre os mesmos alvos na mesma ordem. Recuperar mensagens de sessões selecionadas; em lote medir DLP e verificar cada solução.
- IV-C: P = custo inicial em multiplicações; Q_i = custo individual na mesma unidade. C1(N)=NP+ΣQ_i; C2(N)=P+ΣQ_i; diferença=(N−1)P; custo médio=C2/N. Separar métricas auxiliares e tempos, que não obedecem necessariamente igualdade exata. Gráficos acumulado e médio; N=1,5,10,20,30, prefixos do mesmo conjunto.
- IV-D: conectar com Adrian et al. 2015, seção 2/Figura 1. NFS pré-computa principalmente por p; BSGS por p,g,n,m. Reutilização convencional de BSGS não muda sua ordem assintótica individual. Não reproduzimos Logjam nem generalizamos que grupos padronizados são necessariamente inseguros. Logjam envolveu também downgrade de protocolo; não confundir com MITM simples do V.

### V — Ausência de autenticação
- V-A: D1 ou diagrama pequeno, comparar canal passivo e ativo.
- V-B: X, Eva intercepta/substitui valores públicos no canal simulado e estabelece dois segredos, cada um com um interlocutor; cada lado usa a própria transcrição. Eva deriva chaves para cada perna, recupera e retransmite mensagem cifrada; não consulta dados privados. Contagem de DLP=0. Se os dois segredos coincidem acidentalmente em instância pequena, explicar e escolher caso demonstrativo que os distingue.
- V-C: repetir em R se teste de fluidez permitir; explicar autenticação de identidades por assinaturas/certificados conceitualmente. Não criar rede real ou protocolo de autenticação completo. Resultado: aumentar parâmetros não corrige ausência de autenticação.

## 7. Metodologia quantitativa

Métrica principal: multiplicações modulares (quadraturas inclusas, discriminar contagem de cada tipo se útil). Separadamente: inversões, comparações, consultas/inserções de tabela, pico de entradas armazenadas e tempo de algoritmo. Não tratar elementos como bytes. Registrar custo de uma exponenciação, quatro exponenciações legítimas, DLP isolado e exponenciação adicional para recuperar S; não comparar esses custos como se fossem a mesma tarefa. Excluir geração/validação de parâmetros, renderização, animação, verificação posterior e criptografia do tempo DLP. Se medir fluxo completo, rotular como outra métrica. Para tempos, usar performance.now, aquecimento, 3 repetições, mediana e dispersão (IQR ou min–max claramente definido); medir operações muito rápidas em lotes e registrar tamanho do lote. Ordem das medições balanceada/intercalada quando possível; cache frio para cenário independente; medir pré-computação e consulta separadamente; não misturar animação e benchmark. Ambiente: navegador, versão, SO e CPU se disponível. Resultados de tempo são dependentes do ambiente e instrumentação.

| Estudo | Amostra inicial | Controle | Evidência |
|---|---|---|---|
| E1 crescimento | 12 instâncias por grupo, algoritmos permitidos na tabela | mesmos a/A por algoritmo; b para custo DHM | G1 operações vs ordem (log), tempos/memória em tabela |
| E2 ordem | 30 por subgrupo X e X-fraco | mesmo p, a uniforme em cada domínio, mesmos alvos entre algoritmos | G2 comparação de custos por grupo |
| E3 expoentes | 30 por política | p,g,n e política de b fixos | G3 pontos/boxplot de custos, com mediana e escala indicada |
| E4 pré-computação | 30 sessões X, prefixos de N | mesmos alvos e ordem nas duas estratégias | G4 custo acumulado; custo médio em gráfico ou tabela |

Fixar listas de expoentes ou gerador determinístico e semente antes de coletar; registrar fixtures de benchmark, separadas dos registros de Eva. Não escolher amostras por resultado desejado. Para E1, não executar busca exaustiva nos grupos cujo pior caso exceda limite, evitando viés de incluir só ataques rápidos. Não substituir ausências por zero. Para E4, recriar tabela em cada repetição da estratégia reutilizada; não transferir cache de outros experimentos. Métricas de tempo de pré-computação e consulta incluem os respectivos cálculos, mas não inicialização do Worker. Resultados teóricos, estimados e medidos devem aparecer com rótulos separados. Gráficos ilustrativos de projeto não são dados empíricos.

Exportar CSV (uma linha por execução ou fase, esquema documentado), JSON (manifesto, dados brutos, parâmetros, algoritmo, política, id, alvo, semente/fixtures de teste, custos, repetição, estado, ambiente, versão); inteiros grandes serializados como strings decimais. Estados: resolvido, inválido, excede limite/não executado, interrompido, erro. Exportar segredo/exp. apenas em fixtures de benchmark ou modo observador explicitamente, nunca na exportação pública de Eva. Preservar dados brutos antes de agregar; tabelas/gráficos do relatório devem ser rastreáveis a uma execução real.

## 8. Limites e testes de aceitação

Limites iniciais: visualização integral de até 100 elementos; traço de até 200 operações (para maior, usar amostra/resumo); busca exaustiva até 1 milhão de multiplicações por instância; BSGS até 150 mil entradas; até 100 sessões por lote. Ajustar após benchmark documentado. Proteger a interface com Worker para cálculos pesados, progresso e cancelamento; interromper sem falsificar métricas. Não permitir ataques completos em R. Testar recursos offline antes da apresentação; se file:// não disponibilizar Web Crypto/Worker no navegador escolhido, fornecer servidor local localhost sem internet. Sem CDN, fontes remotas ou chamadas externas no produto.

Testes obrigatórios: primalidade e ordem dos presets; modularização e inversão; igualdade DHM; vetores D1; DLP em todos os expoentes dos pequenos grupos inclusive zero; rejeição de entrada inválida, alvo fora do subgrupo e parâmetros não suportados; correção do representante; contagem de operações exata em casos pequenos; independência de Eva (entrada exclusivamente pública); cifrar/decriptar UTF-8, rejeitar chave/tag/AAD incorretos; não reutilizar nonce sob chave; isolamento de sessões; cache por chave correta; igualdade do modelo de amortização em operações; MITM simulado com zero DLP; cancelamento, limites, exportação, offline e teste de apresentação. Fase 3 especificará APIs, fixtures e critérios de testes de interface.

## 9. Entregáveis e roteiro de 5 minutos

Entregáveis: HTML autônomo + fallback offline, código-fonte modular/testes, README, dados/gráficos E1–E4, seção 2.5 do relatório (motivação; descrição; experimentos e resultados), roteiro de demonstração. Sugestão de distribuição de 300 s: I 75 s (D1 e comunicação X), II 75 s (Eva e recuperação, gráfico de crescimento e referência R), III 55 s (mesmo p, ordens distintas), IV 55 s (amortização e analogia Logjam), V 40 s (MITM e autenticação). Resultados em lote previamente medidos e importados; ao vivo executar casos rápidos selecionados, sem aguardar lotes. Validar duração na Fase 8. R e restrição de expoentes podem ser aprofundados no modo laboratório, sem excluir os experimentos.

## 10. Referências e estado

- DIFFIE; HELLMAN. New Directions in Cryptography (1976), seção III.
- HOFFSTEIN; PIPHER; SILVERMAN. An Introduction to Mathematical Cryptography (2008), §§1.5, 2.2–2.3, 2.5–2.9.
- ADRIAN et al. Imperfect Forward Secrecy: How Diffie-Hellman Fails in Practice (2015), seção 2 e Figura 1; distinção de Logjam na seção 3.
- RFC 7919, apêndice A.1: https://www.rfc-editor.org/rfc/rfc7919.html#appendix-A.1
- RFC 5869 (HKDF): https://www.rfc-editor.org/rfc/rfc5869
- MDN Web Crypto API: https://developer.mozilla.org/en-US/docs/Web/API/Web_Crypto_API
- MDN Secure contexts: https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Secure_Contexts

Escopo e parâmetros consolidados. Sem implementação, benchmarks ou resultados experimentais nesta fase. Pendências não bloqueantes: implementação da serialização e APIs definidas na Fase 3, calibração de limites e performance, compatibilidade offline, validação de gráficos e duração real. Refinamentos desta versão: roteiro de 5 minutos; matriz explícita de execução de E1; tratamento de S=1 em grupos compostos; distinção entre verificações e custo; regras de separação de dados/exportação; referências técnicas verificadas. Nenhuma ampliação de escopo autorizada implicitamente.
