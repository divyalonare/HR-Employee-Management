ALTER TABLE public.users ADD COLUMN avatar_data text
    CHECK (avatar_data IS NULL OR (
        length(avatar_data) <= 65536 AND avatar_data LIKE 'data:image/jpeg;base64,%'
    ));