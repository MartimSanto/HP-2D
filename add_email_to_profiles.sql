-- Adicionar coluna email na tabela profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email TEXT;

-- Criar índice para melhorar a performance das consultas por email
CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles(email);

-- Sincronizar os emails existentes da tabela auth.users para profiles
UPDATE public.profiles p
SET email = (
    SELECT au.email 
    FROM auth.users au 
    WHERE au.id = p.id
)
WHERE p.email IS NULL;

-- Criar ou substituir função para sincronizar email quando um novo usuário for criado
CREATE OR REPLACE FUNCTION public.handle_new_user_email()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
    -- Atualizar ou inserir o perfil com o email
    INSERT INTO public.profiles (id, username, email, total_goals, created_at, updated_at)
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data->>'username', split_part(NEW.email, '@', 1)),
        NEW.email,
        0,
        NOW(),
        NOW()
    )
    ON CONFLICT (id) 
    DO UPDATE SET 
        email = NEW.email,
        updated_at = NOW();
    
    RETURN NEW;
END;
$$;

-- Criar trigger para sincronizar email quando um usuário for criado ou atualizado
DROP TRIGGER IF EXISTS on_auth_user_created_email ON auth.users;
CREATE TRIGGER on_auth_user_created_email
    AFTER INSERT OR UPDATE OF email ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_user_email();

-- Comentários para documentação
COMMENT ON COLUMN public.profiles.email IS 'Email do usuário sincronizado automaticamente de auth.users';
COMMENT ON FUNCTION public.handle_new_user_email() IS 'Sincroniza o email de auth.users para profiles automaticamente';
