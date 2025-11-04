-- ============================================
-- SETUP COMPLETO DO BANCO DE DADOS
-- Script para configurar tudo do zero
-- ============================================

-- 1. REMOVER TODAS AS POLÍTICAS EXISTENTES
DROP POLICY IF EXISTS "Users can view own profile" ON profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON profiles;
DROP POLICY IF EXISTS "Public profiles are viewable by everyone" ON profiles;
DROP POLICY IF EXISTS "Enable read access for all users" ON profiles;
DROP POLICY IF EXISTS "Enable insert for authenticated users only" ON profiles;
DROP POLICY IF EXISTS "Enable update for users based on id" ON profiles;
DROP POLICY IF EXISTS "Permitir leitura de perfis" ON profiles;
DROP POLICY IF EXISTS "Permitir inserir próprio perfil" ON profiles;
DROP POLICY IF EXISTS "Permitir atualizar próprio perfil" ON profiles;
DROP POLICY IF EXISTS "Permitir atualizar perfis" ON profiles;
DROP POLICY IF EXISTS "Permitir deletar próprio perfil" ON profiles;

-- Remover políticas da tabela statistics
DROP POLICY IF EXISTS "Todos podem ver estatísticas" ON statistics;
DROP POLICY IF EXISTS "Usuários podem inserir suas próprias estatísticas" ON statistics;
DROP POLICY IF EXISTS "Usuários podem atualizar suas próprias estatísticas" ON statistics;

-- 2. REMOVER E RECRIAR AS TABELAS
DROP TABLE IF EXISTS statistics CASCADE;
DROP TABLE IF EXISTS profiles CASCADE;

CREATE TABLE profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT,
    username TEXT,
    total_goals INTEGER DEFAULT 0,
    avatar_url TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. HABILITAR RLS NA TABELA
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

-- 4. CRIAR POLÍTICAS SIMPLES E SEM RECURSÃO
-- Política para SELECT (leitura) - TODOS podem ler todos os perfis (incluindo anônimos para leaderboard)
CREATE POLICY "Permitir leitura de perfis"
    ON profiles
    FOR SELECT
    TO public
    USING (true);

-- Política para INSERT - Usuários podem criar seu próprio perfil
CREATE POLICY "Permitir inserir próprio perfil"
    ON profiles
    FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = id);

-- Política para UPDATE - Usuários podem atualizar seu próprio perfil OU qualquer perfil (para admin)
CREATE POLICY "Permitir atualizar perfis"
    ON profiles
    FOR UPDATE
    TO authenticated
    USING (true)
    WITH CHECK (true);

-- Política para DELETE - Usuários podem deletar apenas seu próprio perfil
CREATE POLICY "Permitir deletar próprio perfil"
    ON profiles
    FOR DELETE
    TO authenticated
    USING (auth.uid() = id);

-- 5. CRIAR FUNÇÃO PARA AUTO-CRIAR PERFIL (sem recursão)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
BEGIN
    INSERT INTO public.profiles (id, email, username, avatar_url, total_goals)
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'username', split_part(NEW.email, '@', 1)),
        NEW.raw_user_meta_data->>'avatar_url',
        0
    );
    RETURN NEW;
EXCEPTION
    WHEN OTHERS THEN
        -- Se houver erro, apenas loga mas não falha
        RAISE WARNING 'Erro ao criar perfil: %', SQLERRM;
        RETURN NEW;
END;
$$;

-- 6. CRIAR TRIGGER PARA NOVOS USUÁRIOS
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_user();

-- 7. CRIAR PERFIS PARA USUÁRIOS EXISTENTES (se não existirem)
INSERT INTO public.profiles (id, email, username, total_goals)
SELECT 
    id, 
    email,
    COALESCE(raw_user_meta_data->>'username', split_part(email, '@', 1)),
    0
FROM auth.users
WHERE NOT EXISTS (
    SELECT 1 FROM public.profiles WHERE profiles.id = auth.users.id
)
ON CONFLICT (id) DO NOTHING;

-- 8. CRIAR FUNÇÃO RPC PARA INCREMENTAR GOLOS
CREATE OR REPLACE FUNCTION increment_goal_count()
RETURNS TABLE (
    id UUID,
    username TEXT,
    total_goals INTEGER
)
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
BEGIN
    UPDATE profiles
    SET total_goals = COALESCE(total_goals, 0) + 1
    WHERE profiles.id = auth.uid();

    RETURN QUERY
    SELECT profiles.id, profiles.username, profiles.total_goals
    FROM profiles
    WHERE profiles.id = auth.uid();
END;
$$;

-- 9. CRIAR TABELA DE ESTATÍSTICAS
CREATE TABLE statistics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
    games_played INTEGER DEFAULT 0,
    games_won INTEGER DEFAULT 0,
    goals_scored INTEGER DEFAULT 0,
    goals_conceded INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(user_id)
);

-- Habilitar RLS
ALTER TABLE statistics ENABLE ROW LEVEL SECURITY;

-- Políticas para statistics
CREATE POLICY "Todos podem ver estatísticas"
    ON statistics
    FOR SELECT
    TO authenticated
    USING (true);

CREATE POLICY "Usuários podem inserir suas próprias estatísticas"
    ON statistics
    FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Usuários podem atualizar suas próprias estatísticas"
    ON statistics
    FOR UPDATE
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- 10. VERIFICAÇÃO FINAL
DO $$
BEGIN
    RAISE NOTICE '✓ Setup completo finalizado com sucesso!';
    RAISE NOTICE '✓ Tabela profiles criada com RLS habilitado';
    RAISE NOTICE '✓ Políticas configuradas sem recursão';
    RAISE NOTICE '✓ Trigger configurado para novos usuários';
    RAISE NOTICE '✓ Perfis criados para usuários existentes';
END $$;
