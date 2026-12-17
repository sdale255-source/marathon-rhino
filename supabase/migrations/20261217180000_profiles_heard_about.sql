-- Optional answer to "How did you hear about Marathon Rhino?" at sign-up.
alter table public.profiles add column if not exists heard_about text;
comment on column public.profiles.heard_about is 'Sign-up answer to "How did you hear about Marathon Rhino?" (optional; "Other: ..." for free text)';
