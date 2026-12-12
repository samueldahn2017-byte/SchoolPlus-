-- =====================================================================
-- SCHOOLPLUS - HIGH SCHOOL INFORMATION MANAGEMENT SYSTEM - DATABASE
-- Paste this whole file into Supabase > SQL Editor > New query > Run
-- =====================================================================

-- ---------- 0. RESET (safe to run this file again: clears old SchoolPlus tables) ----------
drop view if exists student_balances, parent_children, student_period_averages cascade;
drop table if exists school_settings, events, messages, announcements, book_loans, books,
  payroll, expenses, payments, scholarships, invoices, fee_structure, fee_types, fees,
  promotions, report_comments, grades, staff_attendance, attendance, discipline_records,
  clinic_visits, student_health, parent_students, parents, guardians, students, timetable,
  class_subjects, subjects, classes, staff, departments, grading_periods, academic_years,
  profiles cascade;

-- =====================================================================
-- 1. USERS AND ROLES
-- =====================================================================
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role text not null check (role in (
    'admin',          -- runs the whole system
    'principal',      -- oversees everything, approves report cards and expenses
    'vice_principal', -- academics and discipline
    'registrar',      -- admissions and student records
    'accountant',     -- fees, payments, expenses, payroll
    'teacher',        -- attendance and grades for their classes
    'librarian',      -- books and loans
    'nurse',          -- student health records
    'student',
    'parent'
  )),
  phone text,
  email text,
  photo_url text,
  is_active boolean default true,
  created_at timestamptz default now()
);

-- =====================================================================
-- 2. ACADEMIC SETUP
-- =====================================================================
create table academic_years (
  id serial primary key,
  name text unique not null,          -- e.g. '2026/2027'
  start_date date,
  end_date date,
  is_current boolean default false
);

-- Liberian system: 6 periods + 2 semester exams
create table grading_periods (
  id serial primary key,
  academic_year_id int references academic_years(id) on delete cascade,
  name text not null,                 -- '1st Period', '1st Semester Exam'
  semester int check (semester in (1, 2)),
  sort_order int not null,
  start_date date,
  end_date date,
  is_locked boolean default false     -- principal locks grades after approval
);

create table departments (
  id serial primary key,
  name text unique not null,          -- Science, Languages, Social Studies
  head_id uuid references profiles(id)
);

create table staff (
  id serial primary key,
  profile_id uuid unique references profiles(id) on delete cascade,
  staff_number text unique not null,
  department_id int references departments(id),
  position text,                      -- e.g. 'Math Teacher', 'Accountant'
  qualification text,
  hire_date date,
  base_salary numeric default 0,
  status text default 'active' check (status in ('active','on_leave','resigned','retired'))
);

create table classes (
  id serial primary key,
  academic_year_id int references academic_years(id),
  grade_level int check (grade_level between 7 and 12),
  section text,                       -- 'A', 'B'
  name text not null,                 -- 'Grade 10 - A'
  class_teacher_id uuid references profiles(id),
  room text,
  capacity int default 45
);

create table subjects (
  id serial primary key,
  name text not null,
  code text unique,
  department_id int references departments(id)
);

-- Which teacher teaches which subject in which class
create table class_subjects (
  id serial primary key,
  class_id int references classes(id) on delete cascade,
  subject_id int references subjects(id),
  teacher_id uuid references profiles(id),
  unique (class_id, subject_id)
);

create table timetable (
  id serial primary key,
  class_subject_id int references class_subjects(id) on delete cascade,
  day_of_week int check (day_of_week between 1 and 5),   -- 1 = Monday
  start_time time not null,
  end_time time not null,
  room text
);

-- =====================================================================
-- 3. STUDENTS AND PARENTS (parents linked to their children)
-- =====================================================================
create table students (
  id serial primary key,
  profile_id uuid unique references profiles(id),  -- student login (optional)
  student_number text unique not null,
  first_name text not null,
  middle_name text,
  last_name text not null,
  gender text check (gender in ('Male','Female')),
  date_of_birth date,
  place_of_birth text,
  nationality text default 'Liberian',
  county text,
  address text,
  photo_url text,
  previous_school text,
  class_id int references classes(id),
  admission_date date default current_date,
  status text default 'active'
    check (status in ('active','graduated','transferred','suspended','withdrawn'))
);

create table parents (
  id serial primary key,
  profile_id uuid unique references profiles(id),  -- parent login
  full_name text not null,
  phone text not null,
  alt_phone text,
  email text,
  occupation text,
  address text
);

-- One parent can have many children; one child can have many parents
create table parent_students (
  parent_id int references parents(id) on delete cascade,
  student_id int references students(id) on delete cascade,
  relationship text check (relationship in ('Father','Mother','Guardian','Uncle','Aunt','Sibling','Other')),
  is_primary_contact boolean default false,
  can_pick_up boolean default true,
  primary key (parent_id, student_id)
);

create table student_health (
  student_id int primary key references students(id) on delete cascade,
  blood_group text,
  allergies text,
  medical_conditions text,
  emergency_contact_name text,
  emergency_contact_phone text,
  updated_by uuid references profiles(id),
  updated_at timestamptz default now()
);

create table clinic_visits (
  id serial primary key,
  student_id int references students(id) on delete cascade,
  visit_date timestamptz default now(),
  complaint text,
  treatment text,
  sent_home boolean default false,
  recorded_by uuid references profiles(id)
);

create table discipline_records (
  id serial primary key,
  student_id int references students(id) on delete cascade,
  incident_date date default current_date,
  incident text not null,
  action_taken text,                  -- warning, detention, suspension
  parent_notified boolean default false,
  reported_by uuid references profiles(id)
);

-- =====================================================================
-- 4. ATTENDANCE
-- =====================================================================
create table attendance (
  id serial primary key,
  student_id int references students(id) on delete cascade,
  date date not null default current_date,
  status text check (status in ('present','absent','late','excused')),
  note text,
  marked_by uuid references profiles(id),
  unique (student_id, date)
);

create table staff_attendance (
  id serial primary key,
  staff_id int references staff(id) on delete cascade,
  date date not null default current_date,
  status text check (status in ('present','absent','late','on_leave')),
  time_in time,
  time_out time,
  unique (staff_id, date)
);

-- =====================================================================
-- 5. GRADES AND REPORT CARDS
-- =====================================================================
create table grades (
  id serial primary key,
  student_id int references students(id) on delete cascade,
  class_subject_id int references class_subjects(id) on delete cascade,
  grading_period_id int references grading_periods(id),
  score numeric check (score between 0 and 100),
  remarks text,
  entered_by uuid references profiles(id),
  entered_at timestamptz default now(),
  unique (student_id, class_subject_id, grading_period_id)
);

create table report_comments (
  id serial primary key,
  student_id int references students(id) on delete cascade,
  grading_period_id int references grading_periods(id),
  conduct text,                       -- Excellent, Good, Fair, Poor
  class_teacher_comment text,
  principal_comment text,
  approved_by uuid references profiles(id),   -- principal
  approved_at timestamptz,
  unique (student_id, grading_period_id)
);

create table promotions (
  id serial primary key,
  student_id int references students(id) on delete cascade,
  academic_year_id int references academic_years(id),
  decision text check (decision in ('promoted','repeat','graduated','conditional')),
  decided_by uuid references profiles(id)
);

-- =====================================================================
-- 6. FINANCE (accountant)
-- =====================================================================
create table fee_types (
  id serial primary key,
  name text unique not null           -- Tuition, Registration, PTA, Exam, Uniform
);

create table fee_structure (
  id serial primary key,
  academic_year_id int references academic_years(id),
  grade_level int check (grade_level between 7 and 12),
  fee_type_id int references fee_types(id),
  amount numeric not null,
  currency text default 'USD' check (currency in ('USD','LRD'))
);

create table invoices (
  id serial primary key,
  student_id int references students(id) on delete cascade,
  academic_year_id int references academic_years(id),
  description text,
  amount numeric not null,
  due_date date,
  created_by uuid references profiles(id),
  created_at timestamptz default now()
);

create table scholarships (
  id serial primary key,
  student_id int references students(id) on delete cascade,
  academic_year_id int references academic_years(id),
  name text,                          -- e.g. 'Staff child', 'Academic merit'
  discount_amount numeric not null,
  approved_by uuid references profiles(id)
);

create table payments (
  id serial primary key,
  student_id int references students(id) on delete cascade,
  invoice_id int references invoices(id),
  amount numeric not null check (amount > 0),
  method text check (method in ('cash','mobile_money','bank','cheque')),
  reference text,                     -- mobile money / bank reference
  receipt_number text unique not null,
  paid_on date default current_date,
  received_by uuid references profiles(id)
);

create table expenses (
  id serial primary key,
  category text,                      -- Utilities, Supplies, Repairs, Transport
  description text,
  amount numeric not null,
  spent_on date default current_date,
  paid_to text,
  recorded_by uuid references profiles(id),   -- accountant
  approved_by uuid references profiles(id),   -- principal
  status text default 'pending' check (status in ('pending','approved','rejected'))
);

create table payroll (
  id serial primary key,
  staff_id int references staff(id) on delete cascade,
  pay_month date not null,            -- use the 1st of the month
  gross numeric not null,
  deductions numeric default 0,
  net numeric generated always as (gross - deductions) stored,
  status text default 'pending' check (status in ('pending','paid')),
  paid_on date,
  unique (staff_id, pay_month)
);

-- =====================================================================
-- 7. LIBRARY
-- =====================================================================
create table books (
  id serial primary key,
  title text not null,
  author text,
  isbn text,
  category text,
  copies_total int default 1
);

create table book_loans (
  id serial primary key,
  book_id int references books(id) on delete cascade,
  student_id int references students(id) on delete cascade,
  borrowed_on date default current_date,
  due_on date,
  returned_on date,
  issued_by uuid references profiles(id)
);

-- =====================================================================
-- 8. COMMUNICATION AND CALENDAR
-- =====================================================================
create table announcements (
  id serial primary key,
  title text not null,
  body text not null,
  audience text default 'all'
    check (audience in ('all','staff','teachers','parents','students')),
  posted_by uuid references profiles(id),
  created_at timestamptz default now()
);

create table messages (
  id serial primary key,
  sender_id uuid references profiles(id),
  recipient_id uuid references profiles(id),
  subject text,
  body text not null,
  sent_at timestamptz default now(),
  read_at timestamptz
);

create table events (
  id serial primary key,
  title text not null,
  description text,
  start_date date not null,
  end_date date,
  event_type text check (event_type in ('exam','holiday','meeting','sports','pta','other'))
);

-- =====================================================================
-- 9. READY-MADE VIEWS (shortcuts the pages will use)
-- =====================================================================

-- Each parent and all of their children
create view parent_children as
select p.id as parent_id, p.profile_id as parent_profile_id, p.full_name as parent_name,
       ps.relationship, ps.is_primary_contact,
       s.id as student_id, s.student_number,
       s.first_name || ' ' || s.last_name as student_name,
       c.name as class_name
from parent_students ps
join parents p on p.id = ps.parent_id
join students s on s.id = ps.student_id
left join classes c on c.id = s.class_id;

-- What each student owes
create view student_balances as
select s.id as student_id, s.student_number,
       s.first_name || ' ' || s.last_name as student_name,
       coalesce((select sum(amount) from invoices i where i.student_id = s.id), 0) as total_billed,
       coalesce((select sum(discount_amount) from scholarships sc where sc.student_id = s.id), 0) as total_discounts,
       coalesce((select sum(amount) from payments pm where pm.student_id = s.id), 0) as total_paid,
       coalesce((select sum(amount) from invoices i where i.student_id = s.id), 0)
     - coalesce((select sum(discount_amount) from scholarships sc where sc.student_id = s.id), 0)
     - coalesce((select sum(amount) from payments pm where pm.student_id = s.id), 0) as balance
from students s;

-- Each student's average per grading period
create view student_period_averages as
select g.student_id, g.grading_period_id, gp.name as period_name,
       round(avg(g.score), 1) as average,
       count(*) as subjects_graded
from grades g
join grading_periods gp on gp.id = g.grading_period_id
group by g.student_id, g.grading_period_id, gp.name;

-- =====================================================================
-- 10. STARTER DATA
-- =====================================================================
insert into academic_years (name, is_current) values ('2026/2027', true);

insert into grading_periods (academic_year_id, name, semester, sort_order) values
 (1,'1st Period',1,1),(1,'2nd Period',1,2),(1,'3rd Period',1,3),(1,'1st Semester Exam',1,4),
 (1,'4th Period',2,5),(1,'5th Period',2,6),(1,'6th Period',2,7),(1,'2nd Semester Exam',2,8);

insert into fee_types (name) values
 ('Tuition'),('Registration'),('PTA'),('Exam Fee'),('Uniform'),('ID Card');

insert into departments (name) values
 ('Science'),('Mathematics'),('Languages'),('Social Studies'),('Administration');

-- =====================================================================
-- 11. SCHOOL SETTINGS (school name, motto, logo - change anytime)
-- =====================================================================
create table school_settings (
  id int primary key default 1 check (id = 1),
  school_name text not null default 'My High School',
  motto text,
  address text,
  phone text,
  email text,
  logo_url text
);
insert into school_settings (id) values (1);
