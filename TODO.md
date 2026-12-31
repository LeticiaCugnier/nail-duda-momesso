# Escopo e andamento — Nail Duda Momesso

## 1. Apresentação pública e conteúdo visual — parcial
- Apresentação profissional da Nail Designer, usando o nome e o logo originais fornecidos: Nail Duda Momesso / Duda Momesso.
- Galeria visual interativa para fotos dos trabalhos realizados; até receber portfólio autoral, as imagens demonstrativas devem continuar claramente identificadas e não atribuídas à designer.
- Seção de vídeos demonstrativos dos procedimentos e do espaço; inserir links reais de YouTube ou Vimeo quando fornecidos.
- Layout responsivo, otimizado prioritariamente para navegação em celulares; visual elegante, delicado e profissional, alinhado ao universo de estética e nail design.

## 2. Serviços, preços e duração — parcial
- Listar detalhadamente tipos de aplicação (alongamentos, blindagem, esmaltação em gel, cutilagem, etc.), divididos entre Mãos e Pés.
- Informar o preço e o tempo estimado de duração de cada serviço.
- Incluir opções combinadas de mãos e pés.
- Os valores e durações atuais são ilustrativos e devem ser confirmados/ajustados pela responsável no painel antes da divulgação.

## 3. Horários, pagamento e regras — parcial
- Exibir claramente dias e horários de funcionamento do estúdio.
- Exibir regras de pagamento, incluindo sinal para confirmação, política de reembolso, chave Pix e tolerância de atraso.
- Horários, valores, Pix e políticas ainda são editáveis/ilustrativos; substituir por condições confirmadas pela responsável antes da publicação.

## 4. Login, cadastro e área da cliente — parcial
- Disponibilizar login simplificado via Google ou número de telefone.
- Exigir no cadastro: nome completo, CPF, telefone (WhatsApp) e e-mail.
- Disponibilizar à cliente consulta dos próprios agendamentos, com remarcação e cancelamento, sem expor dados de outras clientes.
- O código foi implementado, mas a sessão de clientes permanece desabilitada até configurar `NAIL_APP_SESSION_SECRET`; o login por telefone requer token Meta válido e template de autenticação aprovado.

## 5. Agendamento e disponibilidade — parcial
- Permitir escolher serviço (mãos, pés ou ambos), data e horário disponível com base na agenda daquele dia.
- Calcular disponibilidade considerando a duração dos procedimentos, agendamentos existentes e bloqueios.
- Evitar sobreposição/conflito ao criar ou alterar agendamentos.
- Fluxo implementado; o teste operacional de cliente depende de habilitar a chave segura e concluir a autenticação.

## 6. Painel administrativo: clientes e agenda — parcial
- Proteger a área restrita para acesso exclusivo do administrador.
- Somente o administrador pode visualizar, pesquisar e gerenciar a lista completa de cadastros e os dados de clientes (incluindo CPF, e-mail e histórico).
- Permitir visualizar a agenda diária, semanal e mensal.
- Permitir criar, editar e cancelar agendamentos e bloquear horários, períodos e datas comemorativas.
- Painel e APIs protegidos estão implementados; validar com a conta administrativa autorizada antes do uso real.

## 7. Automação via WhatsApp — parcial
- Enviar ao número do administrador um resumo diário da agenda (exemplo solicitado: diariamente às 07:00).
- Enviar aviso imediato ao administrador sempre que uma cliente realizar novo agendamento, remarcar ou cancelar horário.
- Não simular envio: credenciais do provedor WhatsApp e telefone do administrador precisam estar configurados; tratar falhas sem perder a ação de agenda.
- A consulta somente de leitura à Meta retornou HTTP 401/código 190 para o token atual; nenhum WhatsApp foi enviado. A tarefa diária só pode ser criada após a publicação.

## 8. Entrega — Preview concluído; publicação pendente de solicitação
- [x] Implementar e verificar a aplicação no Preview do projeto, sem publicar para o público sem solicitação explícita.
- [x] Manter rotas declaradas em `/manus-routes.json`.
- [ ] Personalizar serviços, preços, expediente, regras, Pix, fotos e vídeos; configurar credenciais; testar fluxos e publicar quando autorizado.
