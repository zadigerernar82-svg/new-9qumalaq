-- Ашық бөлмелер: лоббидегі тізімде көрінеді, кодсыз қосылуға болады.
-- Тізімді клиент тікелей оқымайды: `game` Edge Function-ның `list` әрекеті
-- тек қауіпсіз өрістерді (код, есім, аватар, уақыт) қайтарады.
alter table public.rooms add column if not exists is_public boolean not null default false;

-- Лобби сұранысы: күтудегі, бос орны бар ашық бөлмелер, жаңасы алдымен
create index if not exists rooms_public_lobby_idx
  on public.rooms (updated_at desc)
  where is_public and status = 'waiting' and guest_id is null;
