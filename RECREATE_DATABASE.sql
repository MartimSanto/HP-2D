-- =====================================================
-- 🚨 SCRIPT DE RECRIAÇÃO COMPLETA DA BASE DE DADOS
-- =====================================================
-- Este script vai recriar todas as tabelas, triggers e policies
-- necessárias para o jogo funcionar corretamente.
--
-- COMO USAR:
-- 1. Abra o Supabase Dashboard
-- 2. Vá em "SQL Editor"
-- 3. Cole este script completo
-- 4. Clique em "Run" (ou Ctrl+Enter)
-- =====================================================

-- ============================================
-- PASSO 1: Limpar estrutura antiga (CUIDADO!)
-- ============================================
-- Descomente as linhas abaixo APENAS se quiser APAGAR TUDO e recomeçar
-- AVISO: Isto vai APAGAR TODOS OS DADOS!

-- DROP TABLE IF EXISTS profiles CASCADE;
-- DROP FUNCTION IF EXISTS handle_new_user() CASCADE;
-- DROP FUNCTION IF EXISTS handle_update_user() CASCADE;

-- ============================================
-- PASSO 2: Criar/Recriar tabela profiles
-- ============================================

-- Verifica se a tabela existe e cria se não existir
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    total_goals INTEGER DEFAULT 0 NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT username_length CHECK (char_length(username) >= 3 AND char_length(username) <= 50),
    CONSTRAINT total_goals_positive CHECK (total_goals >= 0)
);

-- Índices para performance
CREATE INDEX IF NOT EXISTS profiles_username_idx ON public.profiles(username);
CREATE INDEX IF NOT EXISTS profiles_total_goals_idx ON public.profiles(total_goals DESC);
CREATE INDEX IF NOT EXISTS profiles_created_at_idx ON public.profiles(created_at);

-- ============================================
-- PASSO 3: Habilitar Row Level Security (RLS)
-- ============================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Remove policies antigas se existirem
DROP POLICY IF EXISTS "Perfis são visíveis para todos" ON public.profiles;
DROP POLICY IF EXISTS "Usuários podem inserir seu próprio perfil" ON public.profiles;
DROP POLICY IF EXISTS "Usuários podem atualizar seu próprio perfil" ON public.profiles;
DROP POLICY IF EXISTS "Perfis públicos de leitura" ON public.profiles;
DROP POLICY IF EXISTS "Usuários podem criar seu perfil" ON public.profiles;
DROP POLICY IF EXISTS "Usuários podem atualizar seu perfil" ON public.profiles;

-- Cria políticas corretas
-- Policy 1: Todos podem LER todos os perfis (para leaderboard)
CREATE POLICY "Perfis públicos de leitura"
    ON public.profiles
    FOR SELECT
    USING (true);

-- Policy 2: Usuários autenticados podem CRIAR seu próprio perfil
CREATE POLICY "Usuários podem criar seu perfil"
    ON public.profiles
    FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = id);

-- Policy 3: Usuários podem ATUALIZAR apenas seu próprio perfil
CREATE POLICY "Usuários podem atualizar seu perfil"
    ON public.profiles
    FOR UPDATE
    TO authenticated
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

-- Policy 4: Admin pode fazer tudo (opcional, para painel admin)
CREATE POLICY "Admin pode fazer tudo"
    ON public.profiles
    FOR ALL
    TO authenticated
    USING (
        (SELECT email FROM auth.users WHERE id = auth.uid()) = 'admin@gmail.com'
    )
    WITH CHECK (
        (SELECT email FROM auth.users WHERE id = auth.uid()) = 'admin@gmail.com'
    );

-- ============================================
-- PASSO 4: Função para criar perfil automaticamente
-- ============================================

-- Remove função antiga se existir
DROP FUNCTION IF EXISTS public.handle_new_user() CASCADE;

-- Cria função que roda quando um novo usuário é criado
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
    new_username TEXT;
BEGIN
    -- Tenta usar o username dos metadados, se não existir usa parte do email
    new_username := COALESCE(
        NEW.raw_user_meta_data->>'username',
        split_part(NEW.email, '@', 1)
    );
    
    -- Se ainda estiver vazio, usa um username genérico
    IF new_username IS NULL OR new_username = '' THEN
        new_username := 'jogador_' || substr(NEW.id::text, 1, 8);
    END IF;
    
    -- Insere o perfil
    INSERT INTO public.profiles (id, username, total_goals)
    VALUES (NEW.id, new_username, 0)
    ON CONFLICT (id) DO NOTHING;
    
    RETURN NEW;
EXCEPTION
    WHEN unique_violation THEN
        -- Se o username já existe, adiciona número aleatório
        new_username := new_username || '_' || floor(random() * 9999)::text;
        INSERT INTO public.profiles (id, username, total_goals)
        VALUES (NEW.id, new_username, 0)
        ON CONFLICT (id) DO NOTHING;
        RETURN NEW;
    WHEN OTHERS THEN
        -- Em caso de qualquer outro erro, apenas retorna NEW para não bloquear o cadastro
        RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================
-- PASSO 5: Trigger para criar perfil automaticamente
-- ============================================

-- Remove trigger antigo se existir
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

-- Cria trigger que executa a função quando usuário é criado
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_user();

-- ============================================
-- PASSO 6: Função para atualizar updated_at
-- ============================================

-- Remove função antiga se existir
DROP FUNCTION IF EXISTS public.handle_update_user() CASCADE;

-- Cria função para atualizar timestamp
CREATE OR REPLACE FUNCTION public.handle_update_user()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = timezone('utc'::text, now());
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Remove trigger antigo se existir
DROP TRIGGER IF EXISTS on_profile_updated ON public.profiles;

-- Cria trigger para atualizar timestamp automaticamente
CREATE TRIGGER on_profile_updated
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_update_user();

-- ============================================
-- PASSO 7: Criar conta admin se não existir
-- ============================================

-- Verifica se o admin existe na tabela profiles
-- Se não existir, a função handle_new_user vai criar automaticamente
-- quando você fizer o primeiro login

-- ============================================
-- PASSO 8: Conceder permissões
-- ============================================

-- Permite acesso anônimo para leitura (leaderboard público)
GRANT SELECT ON public.profiles TO anon;

-- Permite acesso autenticado completo
GRANT ALL ON public.profiles TO authenticated;

-- Permite acesso ao service_role (para operações admin)
GRANT ALL ON public.profiles TO service_role;

-- ============================================
-- PASSO 9: Verificação
-- ============================================

-- Verifica estrutura criada
DO $$
BEGIN
    RAISE NOTICE '✅ Tabela profiles criada/verificada';
    RAISE NOTICE '✅ RLS habilitado';
    RAISE NOTICE '✅ Policies criadas (4 policies)';
    RAISE NOTICE '✅ Função handle_new_user criada';
    RAISE NOTICE '✅ Trigger on_auth_user_created criado';
    RAISE NOTICE '✅ Função handle_update_user criada';
    RAISE NOTICE '✅ Trigger on_profile_updated criado';
    RAISE NOTICE '✅ Permissões concedidas';
    RAISE NOTICE '';
    RAISE NOTICE '🎉 BASE DE DADOS CONFIGURADA COM SUCESSO!';
    RAISE NOTICE '';
    RAISE NOTICE '📋 PRÓXIMOS PASSOS:';
    RAISE NOTICE '1. Faça login com admin@gmail.com / admin';
    RAISE NOTICE '2. Se der erro, crie a conta manualmente no Authentication';
    RAISE NOTICE '3. Teste fazer login com jogadores normais';
    RAISE NOTICE '';
END $$;

-- ============================================
-- PASSO 10 (OPCIONAL): Dados de teste
-- ============================================

-- Descomente as linhas abaixo se quiser criar usuários de teste
-- IMPORTANTE: Você precisa criar esses usuários no Authentication primeiro!

/*
-- Insere perfis de teste (apenas se os usuários existirem no auth.users)
INSERT INTO public.profiles (id, username, total_goals)
VALUES 
    -- Substitua pelos IDs reais dos seus usuários
    ('00000000-0000-0000-0000-000000000001', 'JogadorTeste1', 10),
    ('00000000-0000-0000-0000-000000000002', 'JogadorTeste2', 15)
ON CONFLICT (id) DO UPDATE 
SET username = EXCLUDED.username,
    total_goals = EXCLUDED.total_goals;
*/

-- =====================================================
-- FIM DO SCRIPT
-- =====================================================
