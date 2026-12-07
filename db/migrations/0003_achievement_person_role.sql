-- Achievement posters: the person is a student (shown with a register number) or a staff member (shown with a designation).
alter table public.poster_content
  add column if not exists person_role text check (person_role is null or person_role in ('student', 'staff')),
  add column if not exists register_number text check (register_number is null or char_length(register_number) <= 40);
