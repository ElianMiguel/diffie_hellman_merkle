# Diretrizes permanentes — DHM Lab

## Autoridade e escopo

Leia integralmente, antes de alterar código, `docs/01_PROJETO_MATEMATICO_EXPERIMENTAL.md`, `docs/02_PROJETO_VISUAL_INTERATIVO.md` e `docs/03_ESPECIFICACAO_TECNICA.md`. Os três são a especificação de referência; o primeiro estabelece requisitos científicos, o segundo requisitos visuais, o terceiro contratos técnicos. Preserve as decisões aprovadas. A aplicação é um laboratório local, com sessões sintéticas geradas por ela própria, nunca uma ferramenta para atacar sistemas externos ou uma solução de segurança de produção.

## Restrições de trabalho

- Execute apenas a fase explicitamente solicitada. Na Fase 4, não desenvolver a interface completa; na Fase 5, integrar sem alterar resultados matemáticos.
- Trabalhe somente dentro da pasta do projeto. Não faça commits, push, publicação ou mudanças fora dela sem autorização expressa. Não apague trabalho existente sem motivo e registro.
- Priorize simplicidade, correção, testabilidade, legibilidade e ausência de arquivos redundantes. Sem frameworks de UI, backend, rede real, TLS, Logjam, NFS ou novos algoritmos fora do escopo.
- BigInt para aritmética; Web Crypto para HKDF/AES-GCM; Eva recebe exclusivamente projeção pública e calcula os dados recuperados. Não usar segredos privados ou resultados esperados como atalho.
- Não inventar benchmarks, resultados, testes, suporte de navegador ou evidências. Diferencie teoria, estimativa, fixture e medição; preserve metadados e dados brutos.
- Teste incrementalmente, use limites de execução e documente falhas, bloqueios e desvios. Não modificar especificações aprovadas para esconder inconsistências; explicite propostas de alteração.
- Interface em português; cinco capítulos progressivos; demonstração de até cinco minutos; funcionamento offline testado. Canal público com fundo #CBD5E1, texto #1E293B e contornos #64748B.

Ao concluir uma fase, apresente: alterações e arquivos relevantes, comandos efetivamente executados, resultados reais dos testes, requisitos atendidos, falhas/itens não testados e próximos passos. Não afirmar conclusão de critérios que não foram verificados.
