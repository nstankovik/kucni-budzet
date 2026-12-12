-- 0008: poziv na broj sa računa (iz IPS QR koda) za sigurno povezivanje sa uplatom na izvodu.
alter table bills add column payment_ref text;
