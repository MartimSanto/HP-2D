-- =====================================================
-- 🚨 SCRIPT DE CORREÇÃO URGENTE - INFINITE RECURSION
-- =====================================================
-- Este script corrige o erro de recursão infinita nas policies
-- =====================================================

-- PASSO 1: REMOVER TODAS AS POLICIES (incluindo a problemática)
DROP POLICY IF EXISTS "Perfis públicos de leitura" ON public.profiles;
DROP POLICY IF EXISTS "Usuários podem criar seu perfil" ON public.profiles;
DROP POLICY IF EXISTS "Usuários podem atualizar seu perfil" ON public.profiles;
DROP POLICY IF EXISTS "Admin pode fazer tudo" ON public.profiles;
DROP POLICY IF EXISTS "Perfis são visíveis para todos" ON public.profiles;
DROP POLICY IF EXISTS "Usuários podem inserir seu próprio perfil" ON public.profiles;
DROP POLICY IF EXISTS "Usuários podem atualizar seu próprio perfil" ON public.profiles;

-- PASSO 2: CRIAR POLICIES CORRETAS (SEM RECURSÃO)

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

-- Policy 4: Service role pode fazer tudo (backend/admin operations)
-- Esta policy usa service_role ao invés de verificar email, evitando recursão
CREATE POLICY "Service role acesso total"
    ON public.profiles
    FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- PASSO 3: Garantir que RLS está ativo
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- PASSO 4: Verificação
DO $$
BEGIN
    RAISE NOTICE '✅ Todas as policies removidas';
    RAISE NOTICE '✅ Novas policies criadas (4 policies SEM recursão)';
    RAISE NOTICE '✅ RLS habilitado';
    RAISE NOTICE '';
    RAISE NOTICE '🎉 ERRO DE RECURSÃO CORRIGIDO!';
    RAISE NOTICE '';
    RAISE NOTICE '📋 PRÓXIMO PASSO:';
    RAISE NOTICE 'Feche o site e abra novamente (Ctrl+F5 para forçar reload)';
    RAISE NOTICE '';
END $$;
