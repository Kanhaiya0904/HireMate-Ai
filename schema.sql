CREATE TABLE IF NOT EXISTS public.resume_reviews (
    id UUID PRIMARY KEY,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    filename TEXT NOT NULL,
    role TEXT NOT NULL,
    review JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS public.interviews (
    id UUID PRIMARY KEY,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    resume_id UUID REFERENCES public.resume_reviews(id),
    company TEXT NOT NULL,
    role TEXT NOT NULL,
    summary TEXT NOT NULL DEFAULT '',
    questions JSONB NOT NULL,
    qa JSONB,
    evaluation JSONB,
    CHECK ((qa IS NULL) = (evaluation IS NULL))
);