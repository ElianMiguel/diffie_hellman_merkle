# DHM Lab — Fase 2: projeto visual e interativo

**Versão:** 1.1 — revisão da paleta e aprovação da interface de 03/12/2026  
**Estado:** design aprovado com alteração do cinza do canal público; nenhuma interface implementada.  
**Base normativa:** `01_PROJETO_MATEMATICO_EXPERIMENTAL.md` (Fase 1). Em caso de conflito, preservar os requisitos matemáticos e científicos da Fase 1. Não transformar esboços em dados de experimento.

## 1. Direção de produto

O laboratório é uma experiência de investigação, não uma coleção de calculadoras nem um aplicativo de mensagens genérico. A interface deve tornar evidente o que é transmitido, o que fica privado, o que Eva conhece, o que ela calcula e qual é a consequência sobre a comunicação. Toda ação deve responder a uma pergunta matemática ou de segurança. A apresentação dura até cinco minutos; o laboratório completo oferece aprofundamento livre.

**Decisão de design:** uma aplicação de página única, com um estado central de sessão e cinco capítulos. O usuário nunca perde a história ao trocar de capítulo; a sessão experimental criada em I é retomada em II, e seu grupo é reutilizado em III/IV. O cenário de referência prática e o caso fraco são sessões separadas, sem substituir silenciosamente a sessão principal. Em V, uma nova sessão ativa é explicitamente criada. Não usar cinco aplicações independentes.

## 2. Organização global

Cabeçalho compacto: marca DHM Lab, subtítulo "Troca de chaves e segurança", seletor Apresentação/Laboratório, indicador da sessão e botão de reinício com confirmação se houver dados a perder. Navegação: 01 Comunicação; 02 Criptoanálise; 03 Parâmetros; 04 Pré-computação; 05 Autenticação. Resultados é uma área transversal no modo laboratório, não um sexto passo obrigatório da apresentação.

Área principal: título-pergunta, contexto de uma linha, visualização principal, ação principal visível e conclusão curta baseada no estado real. Um painel de detalhes expansível contém equações, parâmetros completos, traço, métricas, referências e limitações. Barra inferior de progresso com anterior/próximo no modo apresentação. Sem telas iniciais decorativas ou splash; abrir diretamente em I.

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│ DHM Lab                         Sessão X · 01    Apresentação | Laboratório │
├─────────────────┬───────────────────────────────────────────────────────────┤
│ 01 Comunicação  │ 01 / 05   Como estabelecer um segredo?                  │
│ 02 Criptoanálise│ Caso didático | Sessão experimental | Referência prática │
│ 03 Parâmetros   │                                                           │
│ 04 Pré-comput.  │       ALICE        CANAL PÚBLICO           BOB            │
│ 05 Autenticação │       [a, A]           A →                [b, B]          │
│                 │                        ← B                                │
│ Resultados     │        [S_A]       Dados observados        [S_B]           │
│                 │                          ↓                                │
│                 │                        EVA                                │
│                 │                 p, g, n, A, B; S=?                        │
│                 │                                                           │
│                 │ [Próximo cálculo]       [Ver matemática e detalhes]      │
├─────────────────┴───────────────────────────────────────────────────────────┤
│  Anterior                               1 de 5                  Próximo   │
└─────────────────────────────────────────────────────────────────────────────┘
```

Esboço funcional, não layout pixel a pixel. Em telas estreitas, navegação vira barra superior compacta, painéis empilham e ordem Alice/canal/Bob/Eva permanece inteligível. Projetar primeiro para projetor 16:9 (1366×768 e 1920×1080), depois desktop e celular. Conteúdo essencial sem rolagem vertical no modo apresentação; detalhes podem abrir painel/rolar. Não comprimir texto a ponto de inviabilizar leitura.

## 3. Identidade visual e acessibilidade

Direção: acadêmica, moderna e sóbria; fundo claro neutro como padrão, tipografia de sistema, hierarquia forte e sem efeitos ornamentais. Cores semânticas: Alice azul #1D4ED8; Bob verde #047857; Eva âmbar escuro #B45309; canal público cinza-azulado claro #CBD5E1 (fundo), texto #1E293B e contorno/setas #64748B; não usar texto branco sobre esse fundo. Usar fundos suaves e texto de contraste alto, não branco sobre amarelo claro. Sucesso/erro com ícone e rótulo além de cor. Informações privadas: cadeado e rótulo "Privado"; públicas: olho/canal e rótulo "Público"; segredo comum: chave e rótulo "Compartilhado (não transmitido)". Não usar exclusivamente cor para distinguir participantes ou séries. Gráficos com marcadores/linhas diferentes, legendas e alternativa tabular.

Tipografia: 28–36 px para pergunta principal em apresentação, 18–22 px para conteúdo principal, 14–16 px para detalhes; números tabulares e monoespaçados para valores extensos. Espaçamento generoso, linhas curtas; parâmetros gigantes truncados apenas visualmente, com expansão/cópia do valor integral. Ícones SVG simples, fórmulas por HTML/SVG ou biblioteca local empacotada; sem CDN. Foco de teclado visível, controles com nomes claros, alvos clicáveis generosos, texto alternativo para diagramas, respeito a prefers-reduced-motion. Animação somente para indicar fluxo ou destacar cálculo/colisão; sempre pulável e reproduzível, sem tempo de animação no benchmark.

## 4. Dois modos e continuidade

| Aspecto | Apresentação | Laboratório |
|---|---|---|
| Objetivo | Percurso guiado de até 5 minutos | Exploração, estudo e coleta de resultados |
| Navegação | Cinco capítulos, ação principal e próximo | Acesso livre e seleção de sessão |
| Parâmetros | Presets e exemplos preparados | Presets + entradas validadas; política de expoentes |
| Visualizações | Uma principal por vez | Traços, comparações e detalhes expansíveis |
| Execução | Casos pequenos/rápidos, lotes reais já importados | Individual e lote, progresso e interrupção |
| Dados | Dados ao vivo ou resultados medidos previamente, identificados | CSV/JSON, metadados e resultados brutos |

O seletor de modo só altera apresentação dos controles, não recria a sessão nem muda algoritmos. Um mesmo estado por sessão alimenta todas as telas. Caso didático não sobrescreve o registro da sessão X. Ao acessar II diretamente sem sessão X, oferecer "Criar sessão experimental" explicitamente, não inventar resultados. Mudança de p/g/política exige nova sessão. Voltar a um passo didático não repete operações reais nem altera contadores de nonce; repetir um cálculo é uma nova ação, explicitamente distinguida. Manter estado em memória durante a visita, com importação/exportação explícitas; sem contas ou armazenamento permanente obrigatório.

## 5. Capítulo 01 — Comunicação

**Pergunta:** Como Alice e Bob estabelecem um segredo sem transmiti-lo?

### 5.1. Caso didático (D1)

Visão principal: Alice e Bob nas extremidades, canal no centro, Eva abaixo. Barra superior de parâmetros p=23, g=5, n=22. Ação "Iniciar troca"; depois avançar/recuar em passos: escolher a,b → calcular A,B → transmitir A,B → calcular S_A,S_B → confirmar igualdade. Caso inicial a=6,b=15, A=8,B=19,S=2. Mostrar equação associada a cada ação, não despejar todas antecipadamente. Setas somente para A e B, nunca S. Eva recebe apenas p,g,n,A,B; seus campos privados permanecem desconhecidos. Alternar visão do observador/Eva; em Eva, ocultar a,b,S e mensagens originais, inclusive nos detalhes e acessibilidade. Reiniciar caso e permitir edição em laboratório. Traço binário expansível.

### 5.2. Sessão experimental X

Manter mesma geometria, substituir valores pequenos pelos reais e acrescentar uma área de mensagem. Ação "Estabelecer sessão" cria X com novos expoentes, salt e chaves. Ação "Enviar mensagem" usa texto predefinido editável; mostrar texto em Alice, ciphertext efetivo no canal/Eva, texto efetivamente decriptado em Bob. Permitir as duas direções em laboratório; na apresentação, priorizar Alice→Bob. Botão/painel "Como o segredo protege a mensagem?" mostra três etapas DHM→HKDF→AES-GCM. Detalhes mostram os valores reais de S, chave (somente observador), salt, nonce, AAD, tag, parâmetros. Não simular ciphertext com texto aleatório nem revelar conteúdo a Eva antes do ataque. Conclusão após sucesso: segredo comum e mensagem recebida; Eva ainda não a decifrou. Ação seguinte "Investigar com Eva" leva II com o id da sessão X.

### 5.3. Referência prática R

Aba ou painel separado "Dimensão real: ffdhe2048". Exibir 2048 bits de p, 2047 bits de n, 617 dígitos de p, valores resumidos expansíveis. Ação de troca/cifragem efetiva, mostrar custo legítimo medido. Ataques completos indisponíveis por política, com razão explícita; não mostrar uma promessa de segurança. Manter X no histórico. No percurso de 5 minutos, mostrar este painel brevemente em II se a fluidez permitir.

## 6. Capítulo 02 — Criptoanálise

**Pergunta:** O que Eva precisa calcular para ler a mensagem?

### 6.1. Introdução didática

D1 com alvo A=8, mostrar DLP g^x=A e depois CDH B^x=S. Dois controles: Busca exaustiva e BSGS. Passo a passo, reproduzir e avançar rapidamente; busca apresenta potência atual e comparação; BSGS apresenta tabela baby steps (j,g^j), sequência giant steps (i,A(g^−m)^i), realce da colisão e x=im+j. Para D1, x=6 e S=2. Não desenhar tabela completa para ordens grandes. Explicação da solução em módulo n. Se a animação for omitida, o resultado permanece o mesmo.

### 6.2. Ataque à sessão X

Painel principal de Eva: registro público da sessão e mensagem cifrada; selecionar alvo A (padrão) ou B em laboratório. Ação "Executar comparação" roda busca e BSGS sobre mesmo alvo com cache frio para BSGS. Mostrar resultado por algoritmo: estado, multiplicações, tempo, entradas armazenadas, expoente recuperado e verificação. Após DLP, executar recuperação do segredo, derivação e AES-GCM; mostrar mensagem original somente após autenticação bem-sucedida. Não transferir segredo do observador. Ao interromper, mostrar operações feitas até então e estado interrompido, sem mensagem decifrada se não houver sucesso. O botão "Comparar crescimento" abre G1 e referência R; não afirmar limite inferior do DLP.

| Visualização | Informação |
|---|---|
| Comparativo de 3 algoritmos | Uma exponenciação / quatro DHM / DLP isolado, tarefas explicitamente rotuladas |
| G1 | Eixo x log2(n), eixo y log de operações; funções de referência tracejadas, medições pontos/linhas distintas |
| Detalhes | Tempo, repetições, inversões, consultas e armazenamento; custo extra de recuperação separado |

Em gráficos logarítmicos, não plotar zero como 1 silenciosamente: marcar zero fora da escala ou usar tabela com nota. Lacunas por limite são lacunas, não zero. Controle da escala teórica não executa ataques gigantes. Dados reais previamente carregados precisam mostrar origem/versão e estado.

## 7. Capítulo 03 — Parâmetros

**Pergunta:** Um primo grande é suficiente?

### 7.1. Caso didático

p=13 fixo; seletor g=2 ou 3; mostrar F_p^× e realçar <g>, círculo de potências ou sequência com retorno ao 1, n e relação n|p−1. Ação "Alternar base" altera elementos alcançáveis e periodicidade. Mostrar 12 versus 3, não duplicar identidade como elemento distinto. Explicar que g gera o subgrupo, não sempre o grupo inteiro.

### 7.2. Comparação experimental

Dois painéis lado a lado, mesmo p destacado no centro/cabeçalho. X: g=6516363,n=524369; X-fraco: g=3101944,n=32. Ação "Comparar subgrupos" cria novas sessões ou utiliza comparação medida identificada, executa ataques permitidos, mostra operações reais e razão de ordens (≈16.387×, não velocidade). Para evitar S=1 em uma demonstração que pretende mostrar um segredo não trivial, usar preset de expoentes ímpares no caso fraco e rotulá-lo; em E2 amostras seguem política uniforme, sinalizando degeneração quando ocorrer. Não chamar X seguro. G2 por grupo e algoritmo, escala/legenda.

Aba/painel "Expoentes restritos": mesmo p,g,n; domínio completo 1..524368 versus 1..255, b uniforme completo, Eva conhece domínio. Executar E3 ou caso simples, G3 pontos/boxplot, nota sobre espaço de busca. Painel curto sobre fatoração e algoritmos não implementados. Ação próxima "E se várias sessões reutilizarem o grupo?".

## 8. Capítulo 04 — Pré-computação

**Pergunta:** Eva precisa repetir todo o trabalho a cada sessão?

Introdução D1: tabela baby steps fixa e dois alvos diferentes, mostrar mesma tabela e giant steps diferentes. Não fazer nova aula de BSGS. Caso X: histórico com 5 sessões em destaque para apresentação, até 30 em E4 e limite geral 100; cada registro tem id, A/B resumidos, contagem de mensagens, status de recuperação. Ações "Gerar sessões" e "Comparar estratégias"; na apresentação, uma ação guiada pode executar ambas, mantendo claro o que foi feito. Usuário escolhe sessão para ver mensagem recuperada, sem alterar dados brutos. Cache identificado por p,g,n,m; se mudar grupo, invalidar/selecionar outro cache explicitamente. Benchmark independente de caches usados em outros capítulos.

G4: duas curvas de custo acumulado por N, sem/com reutilização, mesma escala, mesma origem e mesmos alvos; valores em multiplicações, marca de custo inicial P; custo médio em tabela/painel. Exibir economia absoluta e percentual calculadas dos resultados, não valores fixos ilustrativos. Verificar diferença (N−1)P. Tempos em detalhes sem promessa de igualdade exata. Texto final: "O que se repete é o trabalho sobre o grupo, não os expoentes privados"; analogia com Adrian et al. (2015) e Figura 1, explicando diferença BSGS/NFS. Nunca intitular este capítulo "Ataque Logjam".

## 9. Capítulo 05 — Autenticação

**Pergunta:** Uma troca de chaves matematicamente difícil basta para garantir a identidade dos participantes?

Dois estados visuais: canal passivo, em que Alice e Bob compartilham S; canal ativo, em que Eva substitui valores públicos na simulação e passa a compartilhar S_AE e S_EB. Ação "Simular Eva ativa" cria nova sessão, evidencia mensagens públicas substituídas e duas pernas do canal, com perspectiva de Alice/Bob/Eva. Ação "Enviar mensagem" demonstra recuperação e retransmissão efetivas usando as duas chaves correspondentes. Contador de DLP = 0; não usar dados privados do observador. Em R, repetir se fluidez comprovada. A interface deixa claro que não houve quebra de AES, nem solução de DLP, nem rede real. Mensagem final: DHM sem autenticação não garante identidade; AES-GCM verifica integridade/autenticidade sob uma chave, não identidade do interlocutor. Assinaturas/certificados apenas explicação, não novo experimento de protocolo.

## 10. Resultados e exportação

Acesso livre no modo laboratório, e atalhos contextuais nos capítulos. Selecionar E1–E4 e execução existente; mostrar metadados (parâmetros, amostra, algoritmo, versão, ambiente, estados, data, unidade), gráficos G1–G4, tabela bruta expansível e resumo estatístico. Controles de execução em lote com progresso, cancelamento e informação de limites. Exportar CSV/JSON; desejável SVG dos gráficos. Importar arquivo de resultados produzido pela aplicação, validar esquema e mostrar "Medido anteriormente" com identificação; nunca fundir ou substituir resultados ao vivo sem ação explícita. Exportação pública de Eva sem privados; fixtures de benchmark/observador com opção explícita e rótulo didático. Não exportar dados reais de usuários, não depender de rede.

## 11. Estados, erros e controles comuns

- Pronto: ação principal habilitada quando parâmetros/sessão válidos; dados ainda desconhecidos rotulados, nunca zero fictício.
- Executando: progresso por fases (pré-computação, busca, recuperação, validação), operações agregadas, botão cancelar; impedir execuções conflitantes; navegação/retorno não corrompe estado.
- Sucesso: resultado calculado e verificado; desbloquear mensagem apenas se AES-GCM aceitar.
- Entrada inválida: explicar causa e como corrigir (p não primo, g fora de faixa, ordem incorreta, expoente inválido, alvo fora do subgrupo).
- Configuração fraca: advertência não bloqueante de caráter didático; indicar segredo degenerado S=1.
- Limite excedido: informar por qual limite, oferecer reduzir parâmetros ou ver teoria. Não executar silenciosamente instância diferente.
- Interrompido: preservar resultado parcial explicitamente rotulado; cache incompleto descartado. Erro: causa clara sem expor stack trace no modo apresentação; detalhes técnicos em laboratório.
- Sem suporte offline: mensagem de diagnóstico e instrução de abrir via localhost; nunca substituir criptografia real por simulação fictícia.

## 12. Roteiro de apresentação (300 segundos)

| Tempo | Ação na tela | Mensagem pedagógica |
|---|---|---|
| 0:00–1:15 | I: D1 em passos rápidos; iniciar X, enviar mensagem | O segredo não é transmitido; permite derivar chaves e cifrar |
| 1:15–2:30 | II: colisão D1 resumida, ataque X, mensagem recuperada; G1 e referência R (troca R se rápida) | Assimetria dos algoritmos e DLP como via de recuperação |
| 2:30–3:25 | III: ciclo p=13 e comparação X/X-fraco | Mesmo primo, ordens diferentes; parâmetros importam |
| 3:25–4:20 | IV: tabela fixa, 5 sessões e G4 medido (lote prévio ou rápido) | Reaproveitamento reduz custo acumulado; analogia, não Logjam |
| 4:20–5:00 | V: contraste passivo/ativo, mensagem recuperada, DLP=0 | Autenticação é necessária independentemente da dificuldade matemática |

Roteiro não cronometrado ainda. Não executar lote completo ao vivo; preparar resultados reais E1–E4, identificados e disponíveis offline. Se R ou BSGS grande forem lentos, manter troca X ao vivo e mostrar resultado R previamente medido, nunca animação de cálculo fictícia. Restrição de expoentes e demais detalhes permanecem disponíveis no laboratório. Fase 8 deve ensaiar e ajustar o roteiro sem eliminar conclusão central.

## 13. Critérios de aceitação visual e interativa

1. Em tela 1366×768, ação principal e visualização essencial de cada capítulo são legíveis sem rolar no modo apresentação; detalhes não ocupam o foco inicial.
2. É possível navegar pelos cinco capítulos em sequência e reutilizar X sem digitar parâmetros novamente; casos didáticos/R não sobrescrevem X.
3. Toda informação privada/pública/compartilhada tem rótulo visual e textual; nenhuma informação privada aparece na perspectiva de Eva até recuperação permitida.
4. Diagramas mostram somente valores realmente transmitidos no canal, ou estão explicitamente identificados como ilustração conceitual. O segredo nunca é mostrado como pacote transmitido.
5. BSGS pequeno mostra colisão verificável; casos maiores usam métricas reais e traço limitado, sem bloquear a interface.
6. Gráficos têm unidades, escala, legenda, distinção teoria/estimativa/medição, tabela alternativa e origem de dados. Não preencher lacunas com zero.
7. Estados inválidos, fracos, cancelados e sem suporte têm feedback correto; limite excedido não vira sucesso. Progresso e cancelamento são operacionais.
8. Modo apresentação e laboratório compartilham resultados; alternar não duplica execução nem altera parâmetros silenciosamente.
9. Uso por teclado, contraste, zoom, redução de movimento e visualização estreita testados. Não depender de cor isolada.
10. Aplicação funciona sem internet em navegador testado; demonstração completa ensaiada até 5 minutos. Sem requisições externas.

## 14. Decisões para Fase 3

A Fase 3 deverá especificar contratos de módulos, formato canônico da transcrição e AAD, estado da sessão, mensagens entre UI e Worker, contadores de operações e cancelamento, esquema de exportação/importação, empacotamento HTML offline, fixtures/testes e prompts de implementação. Não reabrir o escopo matemático. O projeto visual estabelece estrutura e comportamento, não uma implementação ou protótipo executável; pequenos ajustes de layout são permitidos desde que preservem hierarquia, fluxo e critérios de aceitação. Não há decisão de negócio bloqueante; Nome e roteiro preservados; paleta revisada a pedido do usuário. Ajustes menores somente após teste de projeção.

## 15. Revisão de projeção (v1.1)

Substituir o preenchimento escuro #475569 do canal público por #CBD5E1 em todas as telas e diagramas. Usar #1E293B para texto e #64748B para contornos e setas, com rótulos e traços distintos. Fundos claros, não clarear textos essenciais. Testar em projetor real; contraste digital não garante qualidade de projeção.
