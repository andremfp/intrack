-- The old key UNIQUE (date, process_number) ignored user_id: two users logging
-- the same NOC on the same date collided, and the error revealed that another
-- user had that NOC. Scope the key to the owner.
-- The new key is looser than the old one, so no existing row can violate it.
ALTER TABLE public.consultations
  DROP CONSTRAINT consultations_unique_date_process,
  ADD CONSTRAINT consultations_unique_user_date_process
    UNIQUE (user_id, date, process_number);
