-- Assinatura contratada pelo site: fica "pendente" até o Pix ser pago.
alter table assinaturas drop constraint if exists assinaturas_status_check;
alter table assinaturas add constraint assinaturas_status_check
  check (status in ('pendente', 'ativa', 'tolerancia', 'cancelada', 'inadimplente'));

-- As notas grátis de boas-vindas só são zeradas quando a assinatura passa a valer (pagamento confirmado).
drop trigger if exists ao_criar_assinatura on assinaturas;
drop trigger if exists ao_ativar_assinatura on assinaturas;
create trigger ao_ativar_assinatura after insert or update of status on assinaturas
  for each row when (new.status = 'ativa') execute function ao_criar_assinatura();
