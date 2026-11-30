-- Studio: new task kind "kb" (presentation / PDF -> concise structured text for a knowledge base)
alter table public.studio_jobs drop constraint if exists studio_jobs_kind_check;
alter table public.studio_jobs add constraint studio_jobs_kind_check
  check (kind in ('deck_new', 'deck_upgrade', 'deck_editable', 'doc', 'analyze', 'kb', 'research', 'free'));
