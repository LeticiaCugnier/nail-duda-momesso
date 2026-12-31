# Plano — Nail Duda Momesso

## Abordagem de implementação

Aplicação web responsiva em React + TypeScript, servida por Express e tRPC, com persistência MySQL gerenciada por Drizzle. Páginas públicas consultam apenas serviços, horários e regras do estúdio. A área da cliente usa sessão própria assinada e recebe somente os próprios agendamentos; o painel administrativo usa a sessão Manus e procedimentos `adminProcedure`. CPF válido é armazenado criptografado e indexado por HMAC; os campos sensíveis não aparecem em consultas públicas. A cifra e as sessões das clientes dependem de `NAIL_APP_SESSION_SECRET`, valor próprio e estável, diferente das chaves de sessão da plataforma; mutações tRPC também exigem token anti-CSRF.

A agenda gera opções a cada 30 minutos a partir do expediente, duração total dos serviços, compromissos existentes e bloqueios. Reservas e remarcações confirmam conflitos dentro de transação, serializada por dia. WhatsApp usa a Cloud API da Meta por templates pré-aprovados; uma falha no provedor não desfaz a reserva. O endpoint de resumo diário é idempotente e protegido pelo ticket oficial do agendador Manus. A programação de 07:00 depende da publicação da versão e do cadastro posterior da tarefa recorrente. Os valores comerciais, dados pessoais, expediente, chave Pix, vídeo e fotografia são editáveis/demonstrativos até confirmação pela responsável.

Login de cliente: Google Identity Services, com token ID verificado no servidor quando credenciais forem fornecidas; ou código OTP enviado por template de autenticação WhatsApp. Ambos exigem nome completo, CPF, telefone e e-mail antes de reservar. A sessão administrativa é independente e requer a conta proprietária/autorizada do estúdio.

## Estrutura principal

- `client/src/pages/Home.tsx`: apresentação, portfólio, vídeos, catálogo, expediente e regras.
- `client/src/pages/Booking.tsx`: seleção combinada de serviços, data, disponibilidade, confirmação.
- `client/src/pages/Login.tsx`: Google/telefone, OTP e cadastro completo.
- `client/src/pages/Account.tsx`: histórico e ações pessoais da cliente.
- `client/src/pages/Admin.tsx`: agenda, bloqueios, cadastros/histórico, serviços, conteúdo e regras.
- `client/src/components/SiteShell.tsx`: navegação, marca e rodapé.
- `client/src/lib/format.ts`: moeda e conversões de horário em `America/Sao_Paulo`.
- `server/studio-router.ts`: validações, autenticação, operações tRPC e autorização de administração.
- `server/security.ts`: CPF, hashing de busca, OTP e sessão da cliente usando `NAIL_APP_SESSION_SECRET`.
- `server/whatsapp.ts`: integração de templates da Cloud API.
- `server/scheduled.ts`: endpoint de resumo diário autenticado/idempotente.
- `drizzle/schema.ts` e migrações versionadas: tabelas aditivas de agenda e cadastro.
- `shared/catalog.ts`: conteúdo inicial demonstrativo, não política comercial confirmada.

## Direção visual

- **Movimento:** editorial de beleza contemporâneo com referência a revistas independentes e spa minimalista brasileiro.
- **Princípios:** acolhimento; detalhe artesanal; confiança sem ostentação; leitura primeiro no celular.
- **Filosofia de cor:** marfim quente para calma, blush para feminilidade sutil, ameixa-rosada como assinatura e tinta escura para contraste e confiança.
- **Paradigma de layout:** composição editorial assimétrica, hero dividido entre texto e fotografia, margens amplas, listas de serviços sem cartões repetidos e áreas de respiro alternadas.
- **Elementos-símbolo:** selo circular delicado, monograma orgânico desenhado em linha e filetes editoriais de seção.
- **Interação:** seleções claras e táteis; disponibilidade sempre explícita; microtexto explica demonstrações, privacidade e próximos passos.
- **Animação:** transições breves e discretas de opacidade/deslocamento, sem movimento automático intenso; respeitar `prefers-reduced-motion`.
- **Tipografia:** Cormorant Garamond para títulos expressivos, DM Sans para corpo, controles e informação funcional.
- **Essência:** Nail Duda Momesso oferece nail design com atendimento cuidadoso e reservado, agenda clara e personalidade delicada, profissional e serena.
- **Voz:** próxima, elegante e concreta. Exemplos: “Seu momento. Seu melhor detalhe.”; “Escolha o cuidado, encontre um horário e deixe o restante com a gente.”
- **Marca:** aplicar o logo original enviado pela profissional: selo circular escuro com monograma branco “DM”; preservar a imagem sem redesenhar nem deformar.
- **Cor proprietária:** preto-ink `#111315` do selo, apoiado pela paleta marfim `#F8F5F0` e ameixa-rosada `#884B5A` nos detalhes.

## Limites externos

Credenciais de Google e Meta e número WhatsApp do administrador foram cadastrados no armazenamento protegido do projeto. A chave própria `NAIL_APP_SESSION_SECRET` ainda precisa ser adicionada (valor aleatório, único, pelo menos 64 caracteres, estável entre desenvolvimento e produção, pois ambos compartilham o banco com CPF cifrado). Os templates de WhatsApp precisam existir e estar aprovados na Meta. A tarefa diária de 07:00 só pode operar sobre a versão publicada que contenha o callback. Esta entrega não publica o site sem solicitação explícita.
