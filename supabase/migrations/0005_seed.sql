-- 0005: početni podaci BEZ ličnih podataka (odluka 20). Lični podaci: dev/seed.local.sql (van git-a).

insert into locations (id, code, name) values (1, 'valjevo', 'Valjevo'), (2, 'vranje', 'Vranje'), (3, 'zajednicko', 'Zajedničko');

insert into categories (name, grp, kind) values
  ('Plata', 'Prihodi', 'prihod'),
  ('Ostali prihodi', 'Prihodi', 'prihod'),
  ('Grejanje', 'Komunalije', 'opex_fiksni'),
  ('Održavanje zgrade', 'Komunalije', 'opex_fiksni'),
  ('Internet i TV', 'Telekom', 'opex_fiksni'),
  ('Mobilni telefon', 'Telekom', 'opex_fiksni'),
  ('Pretplate i aplikacije', 'Ostalo fiksno', 'opex_fiksni'),
  ('Struja', 'Komunalije', 'opex_varijabilni'),
  ('Voda', 'Komunalije', 'opex_varijabilni'),
  ('Đubre', 'Komunalije', 'opex_varijabilni'),
  ('Hrana i domaćinstvo', 'Domaćinstvo', 'opex_varijabilni'),
  ('Drogerija i kozmetika', 'Domaćinstvo', 'opex_varijabilni'),
  ('Zdravlje i apoteka', 'Zdravlje', 'opex_varijabilni'),
  ('Gorivo i parking', 'Auto', 'opex_varijabilni'),
  ('Restorani i kafići', 'Slobodno vreme', 'opex_varijabilni'),
  ('Odeća i obuća', 'Lično', 'opex_varijabilni'),
  ('Kuća, tehnika i nameštaj', 'Domaćinstvo', 'povremeni'),
  ('Deca i obrazovanje', 'Porodica', 'povremeni'),
  ('Prenosi članovima porodice', 'Porodica', 'povremeni'),
  ('Porezi, takse, putarine', 'Država', 'povremeni'),
  ('Registracija auta', 'Auto', 'povremeni'),
  ('Gotovina (bankomat)', 'Gotovina i nepoznato', 'gotovina'),
  ('Čekovi (nepovezani)', 'Gotovina i nepoznato', 'gotovina'),
  ('Bankarske naknade', 'Bankarski troškovi', 'bankarski'),
  ('Trošak konverzije', 'Bankarski troškovi', 'bankarski'),
  ('Interni prenos', 'Interno', 'interni'),
  ('Za razvrstavanje', 'Ostalo', 'ostalo');

-- Javni primaoci (javna preduzeća i telekomi)
insert into payees (name, match_pattern, default_category_id, default_location_id)
select p.name, p.pattern, c.id, p.loc
from (values
  ('JKP Toplana Valjevo', 'TOPLANA', 'Grejanje', 1),
  ('JKP Vidrak', 'VIDRAK', 'Đubre', 1),
  ('JKP Vodovod Valjevo', 'VODOVOD\s*VALJEVO', 'Voda', 1),
  ('SBB', 'SBB', 'Internet i TV', 1),
  ('JKP Komrad', 'KOMRAD', 'Đubre', 2),
  ('JP Vodovod Vranje', '^JP VODOVOD', 'Voda', 2),
  ('EPS AD Beograd', 'EPS AD', 'Struja', null),
  ('A1 Srbija', 'A1 Srbija', 'Mobilni telefon', null),
  ('Yettel', 'YETTEL|Yettel', 'Mobilni telefon', null)
) as p(name, pattern, cat, loc)
join categories c on c.name = p.cat;

-- Javna pravila (trgovci, javna preduzeća, banke). Lična pravila su u dev/seed.local.sql.
insert into rules (pattern, merchant, category_id, location_id, priority, source)
select r.pattern, r.merchant, c.id, r.loc, 5, 'seed'
from (values
  ('AikBank Cashback', 'AikBank Cashback', 'Ostali prihodi', null::smallint),
  ('strane valute', null, 'Interni prenos', null),
  ('EPS AD|el\. energiju', 'EPS', 'Struja', null),
  ('TOPLANA', 'Toplana Valjevo', 'Grejanje', 1),
  ('VIDRAK', 'Vidrak', 'Đubre', 1),
  ('KOMRAD', 'Komrad', 'Đubre', 2),
  ('VODOVOD\s*VALJEVO|VODOVODVALJEVO', 'Vodovod Valjevo', 'Voda', 1),
  ('^JP VODOVOD', 'Vodovod Vranje', 'Voda', 2),
  ('SBB', 'SBB', 'Internet i TV', 1),
  ('A1 Srbija', 'A1', 'Mobilni telefon', null),
  ('YETTEL|Yettel', 'Yettel', 'Mobilni telefon', null),
  ('MTS', 'mts', 'Mobilni telefon', null),
  ('APPLE\.COM', 'Apple', 'Pretplate i aplikacije', null),
  ('Gradska uprava|Budžet Republike|PUTEVI SRBIJE|AMSS', null, 'Porezi, takse, putarine', null),
  ('Naknada za kori|blankete|naknad', null, 'Bankarske naknade', null),
  ('^Zaduženje partije po ceku', null, 'Čekovi (nepovezani)', null),
  ('LIDL', 'Lidl', 'Hrana i domaćinstvo', null),
  ('MAXI', 'Maxi', 'Hrana i domaćinstvo', null),
  ('EUROPROM', 'Europrom', 'Hrana i domaćinstvo', null),
  ('BELTORG', 'Beltorg', 'Hrana i domaćinstvo', null),
  ('LEON', 'Leon', 'Hrana i domaćinstvo', null),
  ('7 JULI', '7. jul', 'Hrana i domaćinstvo', null),
  ('MP407|MP288|MP260', 'Mercator', 'Hrana i domaćinstvo', null),
  ('TRGOCENTAR|DUCAN|SUPERETA|BRAVO MAX|MESARA|PEKARA|HLEB I KIFLE|NICEFOODS|BOMES|MERE |TR PICASSO|YOU MART|XIN WANG|NEKTAR|SZTR MISIC|DELTA NILION|Y131|Y140|TOP TIM', null, 'Hrana i domaćinstvo', null),
  ('APOTEK|DR MAX|BENU|BIOPHARM|LILLY|Viva Plus', null, 'Zdravlje i apoteka', null),
  ('DR MAX', 'Dr.Max', 'Zdravlje i apoteka', null),
  ('DM |DROGERIE|J03H|J025|J06D|J039', 'dm', 'Drogerija i kozmetika', null),
  ('Madame Coco|ZI NA SA|ORHIDEJA', null, 'Drogerija i kozmetika', null),
  ('OMV', 'OMV', 'Gorivo i parking', null),
  ('PETROL|LUKOIL|EKO SERBIA|NIS |Plavi K|JKP Pijace', null, 'Gorivo i parking', null),
  ('NEW YORKER|GOLDEN LADY|Sinsay|SINSAY|KIGILI|PLANETA SPORT|N SPORT|ECCO|REPLAY|TAKKO|YUMCO|Outlet|ALBI|TUDORS|LEGEND|NOKE OD|DjAK|Reserved|MOLER', null, 'Odeća i obuća', null),
  ('KAFANA|RESTORAN|MEANA|SKADARLIJA|PIAZZA|BOTTE|Caffe|BAR|GELATO|AVLIJA|KONAK|BELLO SOLE|FONTANA|GIARDINO|DIFFER|DREAM CITY|ACKO', null, 'Restorani i kafići', null),
  ('GIGATRON|XIAOMI|IKEA|JYSK|DAMi Furniture|URADI SAM|OKOV|MASINOPROMET|ENMON|AZEL|BJN|VULKAN|Laguna|LAKRIMA|CHIP CARD', null, 'Kuća, tehnika i nameštaj', null),
  ('KANCELARIJA DECIJEG', null, 'Deca i obrazovanje', null)
) as r(pattern, merchant, cat, loc)
join categories c on c.name = r.cat;
