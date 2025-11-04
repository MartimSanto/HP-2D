-- ============================================
-- TESTE RÁPIDO DO LEADERBOARD
-- Execute este script para verificar se tudo está OK
-- ============================================

-- 1. Verificar se a tabela profiles existe e tem dados
SELECT 
    'Total de perfis:' as info,
    COUNT(*) as valor
FROM profiles;

-- 2. Verificar estrutura da tabela profiles
SELECT 
    column_name,
    data_type,
    is_nullable
FROM information_schema.columns
WHERE table_name = 'profiles'
ORDER BY ordinal_position;

-- 3. Verificar políticas RLS ativas
SELECT 
    schemaname,
    tablename,
    policyname,
    permissive,
    roles,
    cmd,
    qual,
    with_check
FROM pg_policies
WHERE tablename = 'profiles';

-- 4. Testar a query do leaderboard (mesma que o JavaScript usa)
SELECT 
    username, 
    total_goals
FROM profiles
ORDER BY total_goals DESC
LIMIT 15;

-- 5. Verificar se há jogadores com golos
SELECT 
    COUNT(*) as jogadores_com_golos
FROM profiles
WHERE total_goals > 0;

-- 6. Inserir alguns dados de teste (OPCIONAL - só execute se quiser dados de teste)
-- COMENTE estas linhas se não quiser dados de teste
/*
INSERT INTO profiles (id, email, username, total_goals)
VALUES 
    (gen_random_uuid(), 'teste1@example.com', 'Jogador Teste 1', 5),
    (gen_random_uuid(), 'teste2@example.com', 'Jogador Teste 2', 10),
    (gen_random_uuid(), 'teste3@example.com', 'Jogador Teste 3', 3)
ON CONFLICT (id) DO NOTHING;
*/
