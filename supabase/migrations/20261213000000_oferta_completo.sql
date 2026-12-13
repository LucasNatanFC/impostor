-- Oferta do Migué Completo (decisão do Lucas em 13/12/2026): R$ 19,90 cheio, promoção a R$ 9,90
-- só dentro de uma janela com data de fim, e o que fica no grátis.
-- O app já usa estes mesmos valores se as linhas não existirem; elas servem para mudar sem nova versão.
--
-- offer.promo_kind: "launch" (lançamento: não risca o cheio, diz "depois, R$ 19,90") ou "sale" (risca).
-- offer.promo_until: último dia da promoção (horário de Brasília), "AAAA-MM-DD". null = sem promoção.
--   Lançamento: 30 dias a partir da publicação na loja. Depois, promoções pontuais (Carnaval, férias),
--   sempre com fim, com o preço cheio cobrado entre uma e outra (CDC, arts. 6º III e 37).
--   O preço cobrado de verdade é o dos dois produtos na Play Console (impostor_completo e
--   impostor_completo_promo); full_brl e promo_brl só aparecem se a loja não responder.
-- free_tier: temas e níveis do grátis e modos que só o Completo libera.
-- price_brl (7,90) ficou da versão anterior e o app não usa mais.
insert into public.app_config (key, value) values
  ('offer', '{"full_brl": 19.90, "promo_brl": 9.90, "promo_until": null, "promo_kind": "launch", "promo_label": ""}'),
  ('free_tier', '{"cats": ["comida", "lugares", "animais", "objetos", "festa"], "levels": ["facil", "medio"], "locked_modes": ["similar", "judge"]}')
on conflict (key) do nothing;
