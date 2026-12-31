# Integrações — Nail Duda Momesso

## Estado atual — 15/10/2026

- O Preview e os endpoints `/`, `/api/health` e `/manus-routes.json` respondem com HTTP 200.
- O Client ID Google e as credenciais da Cloud API Meta estão cadastrados no armazenamento protegido. Uma consulta somente de leitura à Meta foi rejeitada com HTTP 401, código 190; o token atual precisa ser substituído antes de testar envios. A permissão do token também não permitiu verificar os templates.
- Nenhuma mensagem WhatsApp foi enviada e não existe tarefa Heartbeat para o resumo diário.
- `NAIL_APP_SESSION_SECRET` ainda não está configurada. É necessária para sessões das clientes e para ler os CPFs cifrados.
- A publicação automática está desligada. O site continua em Preview.

## Login Google e telefone

O login Google usa Google Identity Services no navegador. O backend valida assinatura e claims do ID token antes de criar a sessão; não confia no perfil enviado diretamente pelo navegador. A origem JavaScript do Preview e, depois, a origem pública devem estar permitidas no cliente OAuth Web.

O login por telefone envia um código OTP usando um template de autenticação WhatsApp aprovado. O envio requer que a cliente tenha acesso ao número WhatsApp; o código expira e é verificado no servidor. O formulário pede nome completo, CPF válido, telefone/WhatsApp e e-mail antes de permitir reserva.

CPF fica cifrado com AES-256-GCM; uma HMAC separada permite pesquisa/unicidade sem manter o CPF em claro. Gere `NAIL_APP_SESSION_SECRET` com um valor aleatório exclusivo de ao menos 64 caracteres, por exemplo `openssl rand -hex 32`, e cadastre-o pelo cartão de segredo escolhendo “All environments”. A chave deve permanecer estável em desenvolvimento e produção. A mesma base de dados gerenciada é compartilhada pelos dois ambientes. Perder ou trocar essa chave impedirá a leitura de CPF existente. Nunca coloque seu valor no código, Git, `.env.example`, chat ou logs.

## WhatsApp Cloud API

Os nomes de template usados como padrão são no idioma `pt_BR`:

- `nail_client_otp`: categoria Authentication, código OTP e botão Copy Code;
- `nail_admin_alert`: template Utility com uma variável de corpo para novo agendamento, remarcação ou cancelamento;
- `nail_daily_summary`: template Utility com uma variável de corpo para o resumo da agenda.

Os nomes podem ser alterados por `META_WHATSAPP_OTP_TEMPLATE`, `META_WHATSAPP_ALERT_TEMPLATE` e `META_WHATSAPP_DAILY_TEMPLATE`. Os dois templates Utility devem estar aprovados e conter um marcador de variável no corpo, correspondente ao texto enviado pelo app. O OTP precisa ser um template de autenticação com botão OTP Copy Code. A conta também deve permitir enviar mensagens para o destinatário e ele deve ter dado opt-in.

Depois de substituir o token, teste primeiro com um telefone WhatsApp seu e consentido. O teste OTP envia uma mensagem real. Para validar avisos de agenda, crie um cadastro/reserva de teste, confira o novo agendamento, a remarcação e o cancelamento no WhatsApp administrativo. O banco do Preview e o de produção é o mesmo; uma reserva cancelada permanece no histórico. Evite usar dados de clientes reais nos testes.

## Resumo diário

O callback implementado é `POST /api/scheduled/daily-summary`. Ele valida o JWT oficial do agendador, exige correspondência com o `taskUid` vinculado pelo administrador e protege o resumo contra duplicação no mesmo dia. Após publicar, crie uma tarefa Heartbeat para esse endpoint com o cron de seis campos `0 0 10 * * *` (07:00 em `America/Sao_Paulo`, equivalente a 10:00 UTC), habilite retries e vincule no painel o `taskUid` retornado. O agendador chama a versão publicada; o Preview não é um alvo durável. A tarefa só deve ser criada depois da publicação.

## Próximas etapas para publicar

1. Cadastre a chave `NAIL_APP_SESSION_SECRET` no cartão protegido, no escopo “All environments”.
2. Gere na Meta um token válido da WhatsApp Cloud API com a permissão de envio e substitua o token inválido no cartão protegido. Não envie o token pelo chat.
3. Confirme que os três templates acima estão aprovados em `pt_BR`; cadastre as origens JavaScript do Preview e do domínio futuro no cliente OAuth do Google.
4. No painel do estúdio, substitua o conteúdo demonstrativo pelos dados reais: nome, serviços, preços, durações, expediente, regras, chave Pix, endereço, fotos e vídeos.
5. Revise a versão no Preview e, quando autorizada, publique-a. A publicação automática está desligada.
6. Depois da publicação, crie e teste a tarefa Heartbeat das 07:00 BRT e vincule seu `taskUid` no painel.

## Referências oficiais

- [Google Identity Services — verificação de ID token](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token): verificar assinatura, `aud`, `iss` e expiração no servidor; o `sub` é identificador estável.
- [WhatsApp Cloud API — Authentication templates](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/authentication-templates/authentication-templates): modelos de OTP exigem template de autenticação e recomendam confirmar o número.
- [WhatsApp Cloud API — Copy code authentication templates](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/authentication-templates/copy-code-button-authentication-templates): especifica o template pré-aprovado com botão Copy Code e o payload do envio.
- [WhatsApp Cloud API — envio de mensagens](https://developers.facebook.com/documentation/business-messaging/whatsapp/messages/send-messages): mensagens livres só são permitidas dentro da janela de atendimento; fora dela devem ser usados templates aprovados, com opt-in do destinatário.
- [WhatsApp Cloud API — visão geral de templates](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/overview): visão geral de criação, aprovação e categorias de modelos.
