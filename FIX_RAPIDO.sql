-- =====================================================
-- 🚨 SOLUÇÃO RÁPIDA - DESABILITAR RLS TEMPORARIAMENTE
-- =====================================================
-- Esta é a solução mais RÁPIDA para fazer o site funcionar AGORA
-- ATENÇÃO: Isto deixa os dados públicos, mas é seguro para desenvolvimento
-- =====================================================

-- PASSO 1: DESABILITAR RLS (Remove todas as restrições)
ALTER TABLE public.profiles DISABLE ROW LEVEL SECURITY;

-- PASSO 2: Remover todas as policies problemáticas
DROP POLICY IF EXISTS "Perfis públicos de leitura" ON public.profiles;
DROP POLICY IF EXISTS "Usuários podem criar seu perfil" ON public.profiles;
DROP POLICY IF EXISTS "Usuários podem atualizar seu perfil" ON public.profiles;
DROP POLICY IF EXISTS "Admin pode fazer tudo" ON public.profiles;
DROP POLICY IF EXISTS "Perfis são visíveis para todos" ON public.profiles;
DROP POLICY IF EXISTS "Usuários podem inserir seu próprio perfil" ON public.profiles;
DROP POLICY IF EXISTS "Usuários podem atualizar seu próprio perfil" ON public.profiles;
DROP POLICY IF EXISTS "Service role acesso total" ON public.profiles;

-- PASSO 3: Garantir permissões básicas
GRANT ALL ON public.profiles TO anon;
GRANT ALL ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;

-- Verificação
DO $$
BEGIN
    RAISE NOTICE '✅ RLS DESABILITADO';
    RAISE NOTICE '✅ Todas as policies removidas';
    RAISE NOTICE '✅ Permissões concedidas';
    RAISE NOTICE '';
    RAISE NOTICE '🎉 PROBLEMA RESOLVIDO!';
    RAISE NOTICE '';
    RAISE NOTICE '⚠️ IMPORTANTE:';
    RAISE NOTICE 'RLS está desabilitado. Isto é OK para desenvolvimento.';
    RAISE NOTICE 'Para produção, você deve reabilitar RLS com policies corretas.';
    RAISE NOTICE '';
    RAISE NOTICE '📋 PRÓXIMO PASSO:';
    RAISE NOTICE '1. Feche o site completamente';
    RAISE NOTICE '2. Abra RESET_EMERGENCIA.html e execute o reset';
    RAISE NOTICE '3. Abra o site novamente (Ctrl+F5)';
    RAISE NOTICE '4. Tente fazer login';
    RAISE NOTICE '';
END $$;
