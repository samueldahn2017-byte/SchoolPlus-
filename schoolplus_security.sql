-- =====================================================================
-- SCHOOLPLUS - SECURITY RULES (Lesson 2)
-- Run AFTER schoolplus_database.sql. Run it once.
-- Paste into Supabase > SQL Editor > New query > Run
-- =====================================================================

-- ---------- 1. New users start as 'pending' until admin gives them a role ----------
alter table profiles drop constraint if exists profiles_role_check;
alter table profiles add constraint profiles_role_check check (role in (
  'admin','principal','vice_principal','registrar','accountant','teacher',
  'librarian','nurse','student','parent','pending'));
alter table profiles alter column role set default 'pending';

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, email, role)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.email), new.email, 'pending');
  return new;
end; $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- 2. Helper functions ----------
-- Does the logged-in user have one of these roles?
create or replace function public.has_role(variadic roles text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role from profiles where id = auth.uid()) = any(roles), false)
$$;

create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid()
$$;

-- Is the logged-in user this student, or a parent/guardian of this student?
create or replace function public.is_family_of(sid int) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from parent_students ps join parents p on p.id = ps.parent_id
                 where ps.student_id = sid and p.profile_id = auth.uid())
      or exists (select 1 from students s where s.id = sid and s.profile_id = auth.uid())
$$;

-- Does the logged-in teacher teach this student (subject teacher or class teacher)?
create or replace function public.teaches_student(sid int) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from students s join class_subjects cs on cs.class_id = s.class_id
                 where s.id = sid and cs.teacher_id = auth.uid())
      or exists (select 1 from students s join classes c on c.id = s.class_id
                 where s.id = sid and c.class_teacher_id = auth.uid())
$$;

-- ---------- 3. Turn on security for every table + admin and leadership rules ----------
alter table public.profiles enable row level security;
create policy "admin full access" on public.profiles for all using (has_role('admin')) with check (has_role('admin'));
create policy "principal and vp read all" on public.profiles for select using (has_role('principal','vice_principal'));

alter table public.academic_years enable row level security;
create policy "admin full access" on public.academic_years for all using (has_role('admin')) with check (has_role('admin'));
create policy "principal and vp read all" on public.academic_years for select using (has_role('principal','vice_principal'));

alter table public.grading_periods enable row level security;
create policy "admin full access" on public.grading_periods for all using (has_role('admin')) with check (has_role('admin'));
create policy "principal and vp read all" on public.grading_periods for select using (has_role('principal','vice_principal'));

alter table public.departments enable row level security;
create policy "admin full access" on public.departments for all using (has_role('admin')) with check (has_role('admin'));
create policy "principal and vp read all" on public.departments for select using (has_role('principal','vice_principal'));

alter table public.staff enable row level security;
create policy "admin full access" on public.staff for all using (has_role('admin')) with check (has_role('admin'));
create policy "principal and vp read all" on public.staff for select using (has_role('principal','vice_principal'));

alter table public.classes enable row level security;
create policy "admin full access" on public.classes for all using (has_role('admin')) with check (has_role('admin'));
create policy "principal and vp read all" on public.classes for select using (has_role('principal','vice_principal'));

alter table public.subjects enable row level security;
create policy "admin full access" on public.subjects for all using (has_role('admin')) with check (has_role('admin'));
create policy "principal and vp read all" on public.subjects for select using (has_role('principal','vice_principal'));

alter table public.class_subjects enable row level security;
create policy "admin full access" on public.class_subjects for all using (has_role('admin')) with check (has_role('admin'));
create policy "principal and vp read all" on public.class_subjects for select using (has_role('principal','vice_principal'));

alter table public.timetable enable row level security;
create policy "admin full access" on public.timetable for all using (has_role('admin')) with check (has_role('admin'));
create policy "principal and vp read all" on public.timetable for select using (has_role('principal','vice_principal'));

alter table public.students enable row level security;
create policy "admin full access" on public.students for all using (has_role('admin')) with check (has_role('admin'));
create policy "principal and vp read all" on public.students for select using (has_role('principal','vice_principal'));

alter table public.parents enable row level security;
create policy "admin full access" on public.parents for all using (has_role('admin')) with check (has_role('admin'));
create policy "principal and vp read all" on public.parents for select using (has_role('principal','vice_principal'));

alter table public.parent_students enable row level security;
create policy "admin full access" on public.parent_students for all using (has_role('admin')) with check (has_role('admin'));
create policy "principal and vp read all" on public.parent_students for select using (has_role('principal','vice_principal'));

alter table public.student_health enable row level security;
create policy "admin full access" on public.student_health for all using (has_role('admin')) with check (has_role('admin'));
create policy "principal and vp read all" on public.student_health for select using (has_role('principal','vice_principal'));

alter table public.clinic_visits enable row level security;
create policy "admin full access" on public.clinic_visits for all using (has_role('admin')) with check (has_role('admin'));
create policy "principal and vp read all" on public.clinic_visits for select using (has_role('principal','vice_principal'));

alter table public.discipline_records enable row level security;
create policy "admin full access" on public.discipline_records for all using (has_role('admin')) with check (has_role('admin'));
create policy "principal and vp read all" on public.discipline_records for select using (has_role('principal','vice_principal'));

alter table public.attendance enable row level security;
create policy "admin full access" on public.attendance for all using (has_role('admin')) with check (has_role('admin'));
create policy "principal and vp read all" on public.attendance for select using (has_role('principal','vice_principal'));

alter table public.staff_attendance enable row level security;
create policy "admin full access" on public.staff_attendance for all using (has_role('admin')) with check (has_role('admin'));
create policy "principal and vp read all" on public.staff_attendance for select using (has_role('principal','vice_principal'));

alter table public.grades enable row level security;
create policy "admin full access" on public.grades for all using (has_role('admin')) with check (has_role('admin'));
create policy "principal and vp read all" on public.grades for select using (has_role('principal','vice_principal'));

alter table public.report_comments enable row level security;
create policy "admin full access" on public.report_comments for all using (has_role('admin')) with check (has_role('admin'));
create policy "principal and vp read all" on public.report_comments for select using (has_role('principal','vice_principal'));

alter table public.promotions enable row level security;
create policy "admin full access" on public.promotions for all using (has_role('admin')) with check (has_role('admin'));
create policy "principal and vp read all" on public.promotions for select using (has_role('principal','vice_principal'));

alter table public.fee_types enable row level security;
create policy "admin full access" on public.fee_types for all using (has_role('admin')) with check (has_role('admin'));
create policy "principal and vp read all" on public.fee_types for select using (has_role('principal','vice_principal'));

alter table public.fee_structure enable row level security;
create policy "admin full access" on public.fee_structure for all using (has_role('admin')) with check (has_role('admin'));
create policy "principal and vp read all" on public.fee_structure for select using (has_role('principal','vice_principal'));

alter table public.invoices enable row level security;
create policy "admin full access" on public.invoices for all using (has_role('admin')) with check (has_role('admin'));
create policy "principal and vp read all" on public.invoices for select using (has_role('principal','vice_principal'));

alter table public.scholarships enable row level security;
create policy "admin full access" on public.scholarships for all using (has_role('admin')) with check (has_role('admin'));
create policy "principal and vp read all" on public.scholarships for select using (has_role('principal','vice_principal'));

alter table public.payments enable row level security;
create policy "admin full access" on public.payments for all using (has_role('admin')) with check (has_role('admin'));
create policy "principal and vp read all" on public.payments for select using (has_role('principal','vice_principal'));

alter table public.expenses enable row level security;
create policy "admin full access" on public.expenses for all using (has_role('admin')) with check (has_role('admin'));
create policy "principal and vp read all" on public.expenses for select using (has_role('principal','vice_principal'));

alter table public.payroll enable row level security;
create policy "admin full access" on public.payroll for all using (has_role('admin')) with check (has_role('admin'));
create policy "principal and vp read all" on public.payroll for select using (has_role('principal','vice_principal'));

alter table public.books enable row level security;
create policy "admin full access" on public.books for all using (has_role('admin')) with check (has_role('admin'));
create policy "principal and vp read all" on public.books for select using (has_role('principal','vice_principal'));

alter table public.book_loans enable row level security;
create policy "admin full access" on public.book_loans for all using (has_role('admin')) with check (has_role('admin'));
create policy "principal and vp read all" on public.book_loans for select using (has_role('principal','vice_principal'));

alter table public.announcements enable row level security;
create policy "admin full access" on public.announcements for all using (has_role('admin')) with check (has_role('admin'));
create policy "principal and vp read all" on public.announcements for select using (has_role('principal','vice_principal'));

alter table public.messages enable row level security;
create policy "admin full access" on public.messages for all using (has_role('admin')) with check (has_role('admin'));
create policy "principal and vp read all" on public.messages for select using (has_role('principal','vice_principal'));

alter table public.events enable row level security;
create policy "admin full access" on public.events for all using (has_role('admin')) with check (has_role('admin'));
create policy "principal and vp read all" on public.events for select using (has_role('principal','vice_principal'));

alter table public.school_settings enable row level security;
create policy "admin full access" on public.school_settings for all using (has_role('admin')) with check (has_role('admin'));
create policy "principal and vp read all" on public.school_settings for select using (has_role('principal','vice_principal'));


-- ---------- 4. Parents and students read their own records ----------
create policy "family read" on public.attendance for select using (is_family_of(student_id));
create policy "family read" on public.grades for select using (is_family_of(student_id));
create policy "family read" on public.report_comments for select using (is_family_of(student_id));
create policy "family read" on public.promotions for select using (is_family_of(student_id));
create policy "family read" on public.student_health for select using (is_family_of(student_id));
create policy "family read" on public.clinic_visits for select using (is_family_of(student_id));
create policy "family read" on public.discipline_records for select using (is_family_of(student_id));
create policy "family read" on public.invoices for select using (is_family_of(student_id));
create policy "family read" on public.scholarships for select using (is_family_of(student_id));
create policy "family read" on public.payments for select using (is_family_of(student_id));
create policy "family read" on public.book_loans for select using (is_family_of(student_id));

-- ---------- 5. Shared school information (any logged-in user can read) ----------
create policy "logged in read" on public.academic_years for select to authenticated using (true);
create policy "logged in read" on public.grading_periods for select to authenticated using (true);
create policy "logged in read" on public.departments for select to authenticated using (true);
create policy "logged in read" on public.subjects for select to authenticated using (true);
create policy "logged in read" on public.classes for select to authenticated using (true);
create policy "logged in read" on public.class_subjects for select to authenticated using (true);
create policy "logged in read" on public.timetable for select to authenticated using (true);
create policy "logged in read" on public.events for select to authenticated using (true);
create policy "logged in read" on public.fee_types for select to authenticated using (true);
create policy "logged in read" on public.fee_structure for select to authenticated using (true);
create policy "logged in read" on public.books for select to authenticated using (true);

-- School name and logo are visible even before login (for the login page)
create policy "everyone read settings" on school_settings for select
  to anon, authenticated using (true);
create policy "principal edit settings" on school_settings for update
  using (has_role('principal')) with check (has_role('principal'));

-- ---------- 6. Profiles ----------
create policy "read own profile" on profiles for select using (id = auth.uid());
create policy "staff read profiles" on profiles for select
  using (has_role('registrar','accountant','teacher','librarian','nurse'));

-- ---------- 7. Students, parents and their links (registrar) ----------
create policy "registrar manage students" on students for all
  using (has_role('registrar')) with check (has_role('registrar'));
create policy "staff read students" on students for select
  using (has_role('accountant','librarian','nurse'));
create policy "teacher read own students" on students for select
  using (has_role('teacher') and teaches_student(id));
create policy "family read student" on students for select using (is_family_of(id));

create policy "registrar manage parents" on parents for all
  using (has_role('registrar')) with check (has_role('registrar'));
create policy "accountant read parents" on parents for select using (has_role('accountant'));
create policy "parent read self" on parents for select using (profile_id = auth.uid());

create policy "registrar manage links" on parent_students for all
  using (has_role('registrar')) with check (has_role('registrar'));
create policy "accountant read links" on parent_students for select using (has_role('accountant'));
create policy "parent read own links" on parent_students for select
  using (parent_id in (select id from parents where profile_id = auth.uid()));

-- ---------- 8. Academics (teachers, principal) ----------
create policy "principal manage periods" on grading_periods for update
  using (has_role('principal')) with check (has_role('principal'));

create policy "teacher manage attendance" on attendance for all
  using (has_role('teacher') and teaches_student(student_id))
  with check (has_role('teacher') and teaches_student(student_id));

create policy "teacher read own subject grades" on grades for select
  using (has_role('teacher') and exists (select 1 from class_subjects cs
         where cs.id = grades.class_subject_id and cs.teacher_id = auth.uid()));
create policy "teacher write grades if period open" on grades for insert
  with check (has_role('teacher')
    and exists (select 1 from class_subjects cs where cs.id = class_subject_id and cs.teacher_id = auth.uid())
    and not exists (select 1 from grading_periods gp where gp.id = grading_period_id and gp.is_locked));
create policy "teacher update grades if period open" on grades for update
  using (has_role('teacher') and exists (select 1 from class_subjects cs
         where cs.id = grades.class_subject_id and cs.teacher_id = auth.uid()))
  with check (not exists (select 1 from grading_periods gp
         where gp.id = grading_period_id and gp.is_locked));

create policy "teacher manage comments" on report_comments for all
  using (has_role('teacher') and teaches_student(student_id))
  with check (has_role('teacher') and teaches_student(student_id));
create policy "principal manage comments" on report_comments for all
  using (has_role('principal')) with check (has_role('principal'));
create policy "principal manage promotions" on promotions for all
  using (has_role('principal')) with check (has_role('principal'));

create policy "vp manage discipline" on discipline_records for all
  using (has_role('vice_principal')) with check (has_role('vice_principal'));
create policy "teacher report discipline" on discipline_records for insert
  with check (has_role('teacher') and teaches_student(student_id) and reported_by = auth.uid());
create policy "teacher read discipline" on discipline_records for select
  using (has_role('teacher') and teaches_student(student_id));

-- ---------- 9. Health (nurse) ----------
create policy "nurse manage health" on student_health for all
  using (has_role('nurse')) with check (has_role('nurse'));
create policy "nurse manage visits" on clinic_visits for all
  using (has_role('nurse')) with check (has_role('nurse'));

-- ---------- 10. Finance (accountant; principal approves expenses) ----------
create policy "accountant manage finance" on public.fee_types for all using (has_role('accountant')) with check (has_role('accountant'));
create policy "accountant manage finance" on public.fee_structure for all using (has_role('accountant')) with check (has_role('accountant'));
create policy "accountant manage finance" on public.invoices for all using (has_role('accountant')) with check (has_role('accountant'));
create policy "accountant manage finance" on public.scholarships for all using (has_role('accountant')) with check (has_role('accountant'));
create policy "accountant manage finance" on public.payments for all using (has_role('accountant')) with check (has_role('accountant'));
create policy "accountant manage finance" on public.expenses for all using (has_role('accountant')) with check (has_role('accountant'));
create policy "accountant manage finance" on public.payroll for all using (has_role('accountant')) with check (has_role('accountant'));
create policy "principal approve expenses" on expenses for update
  using (has_role('principal')) with check (has_role('principal'));
create policy "accountant read staff" on staff for select using (has_role('accountant'));

-- ---------- 11. Staff see their own HR records ----------
create policy "staff read own record" on staff for select using (profile_id = auth.uid());
create policy "staff read own attendance" on staff_attendance for select
  using (staff_id in (select id from staff where profile_id = auth.uid()));
create policy "staff read own payslips" on payroll for select
  using (staff_id in (select id from staff where profile_id = auth.uid()));

-- ---------- 12. Library (librarian) ----------
create policy "librarian manage books" on books for all
  using (has_role('librarian')) with check (has_role('librarian'));
create policy "librarian manage loans" on book_loans for all
  using (has_role('librarian')) with check (has_role('librarian'));

-- ---------- 13. Announcements and messages ----------
create policy "read announcements for my group" on announcements for select to authenticated
  using (audience = 'all'
    or (audience = 'staff' and my_role() not in ('student','parent','pending'))
    or (audience = 'teachers' and my_role() = 'teacher')
    or (audience = 'parents' and my_role() = 'parent')
    or (audience = 'students' and my_role() = 'student'));
create policy "leaders post announcements" on announcements for insert
  with check (has_role('principal','vice_principal','registrar') and posted_by = auth.uid());
create policy "leaders manage events" on events for all
  using (has_role('principal','vice_principal')) with check (has_role('principal','vice_principal'));

create policy "read my messages" on messages for select
  using (sender_id = auth.uid() or recipient_id = auth.uid());
create policy "send messages" on messages for insert
  with check (sender_id = auth.uid() and my_role() <> 'pending');
create policy "mark my messages read" on messages for update
  using (recipient_id = auth.uid()) with check (recipient_id = auth.uid());

-- ---------- 14. Views follow the same rules as their tables ----------
alter view parent_children set (security_invoker = true);
alter view student_balances set (security_invoker = true);
alter view student_period_averages set (security_invoker = true);