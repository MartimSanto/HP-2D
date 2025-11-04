/* 
 * Configuração de Desenvolvimento - Hóquei 2D
 * 
 * Este arquivo contém informações úteis para desenvolvimento
 */

// ==========================================
// SUPABASE CONFIGURATION
// ==========================================

const SUPABASE_CONFIG = {
    url: 'https://luvrncpemfpwwtovoiwr.supabase.co',
    anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imx1dnJuY3BlbWZwd3d0b3ZvaXdyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTk3Mjk5MDgsImV4cCI6MjA3NTMwNTkwOH0.LBvqwQEwfsgSo7X1kgpMmdx9t6CvRlMuKtPatDLpNBQ',
};

// ==========================================
// DATABASE SCHEMA
// ==========================================

/*
Table: profiles
Columns:
  - id: UUID (Primary Key, references auth.users)
  - username: TEXT (UNIQUE, NOT NULL)
  - total_goals: INTEGER (DEFAULT 0)
  - email: TEXT (opcional, recomendado para painel admin)
  - is_admin: BOOLEAN (DEFAULT false, usado para desbloquear o painel admin)
  - created_at: TIMESTAMP WITH TIME ZONE
  - updated_at: TIMESTAMP WITH TIME ZONE

Indexes:
  - idx_profiles_username (username)
  - idx_profiles_total_goals (total_goals DESC)

RLS Policies:
  - "Profiles are viewable by everyone" (SELECT)
  - "Users can insert own profile" (INSERT)
  - "Users can update own profile" (UPDATE)
  - Opcional: permitir UPDATE/DELETE para utilizadores com is_admin = true
*/

// ==========================================
// GODOT INTEGRATION
// ==========================================

/*
Para integrar novos mapas:

1. Adicionar no script GDScript do mapa:

func _on_baliza_[lado]_area_entered(area: Area2D) -> void:
    if area.is_in_group("bola"):
        # ... seu código existente ...
        
    # Adicionar estas linhas:
    if OS.has_feature("web"):
      # Opcional: indique qual jogador marcou o golo
      # JavaScriptBridge.eval("if (window.setScoringPlayer) window.setScoringPlayer('player1')")
      JavaScriptBridge.eval("if (window.onGoalScored) window.onGoalScored();")

2. A função window.onGoalScored() está em auth.js
3. Ela incrementa automaticamente o contador se o jogador estiver logado
4. Opcional: use window.setScoringPlayer('player1'|'player2') para alternar o jogador ativo antes do golo
*/

// ==========================================
// TESTING CHECKLIST
// ==========================================

/*
✓ Login funciona
✓ Registro funciona
✓ Logout funciona
✓ Jogar sem login funciona
✓ Golos contam quando logado
✓ Golos NÃO contam quando não logado
✓ Leaderboard atualiza automaticamente
✓ Username duplicado é rejeitado
✓ Sessão persiste após refresh
✓ Modal fecha após login
✓ Design está consistente
✓ Responsivo em mobile
✓ Sem erros no console
*/

// ==========================================
// DEPLOYMENT NOTES
// ==========================================

/*
Antes de fazer deploy:

1. Exportar o projeto Godot com as modificações nos .gd files
2. Garantir que todos os arquivos HTML, CSS, JS estão incluídos
3. Verificar se o Supabase URL está configurado corretamente
4. Adicionar o domínio de produção no Supabase (Authentication > URL Configuration)
5. Testar em diferentes navegadores (Chrome, Firefox, Safari, Edge)
6. Verificar performance em mobile

Arquivos necessários:
- Hoquei 2D.html (modificado com auth e leaderboard)
- auth.js (novo arquivo)
- Hoquei 2D.js (gerado pelo Godot)
- Hoquei 2D.wasm (gerado pelo Godot)
- Hoquei 2D.pck (gerado pelo Godot - com .gd modificados)
- Todos os assets (imagens, sons, etc.)

CDN Requirements:
- Supabase JS Client: https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2
*/

// ==========================================
// TROUBLESHOOTING
// ==========================================

/*
Problema: Golos não estão sendo contados
Solução: Verificar se:
  1. Usuário está logado (verificar console)
  2. JavaScriptBridge.eval() está sendo chamado (verificar .gd files)
  3. window.onGoalScored existe (verificar auth.js está carregado)

Problema: Leaderboard não atualiza
Solução:
  1. Verificar conexão com Supabase (network tab)
  2. Verificar RLS policies estão ativas
  3. Verificar se há erros no console

Problema: Não consigo fazer login
Solução:
  1. Verificar email/password corretos
  2. Verificar se Supabase está online
  3. Verificar console para erros

Problema: Username já existe
Solução:
  1. Escolher outro username
  2. Sistema verifica automaticamente antes de criar

Problema: Modal não fecha após login
Solução:
  1. Verificar se closeAuthModal() está sendo chamado
  2. Verificar se não há erros JavaScript
*/

// ==========================================
// API REFERENCE
// ==========================================

/*
auth.js - Funções principais:

initAuth()
  - Inicializa autenticação
  - Carrega sessão existente
  - Configura listeners

openAuthModal()
  - Abre modal de login/registro

closeAuthModal()
  - Fecha modal

handleLogin(event)
  - Processa login
  - event: Form submit event

handleRegister(event)
  - Processa registro
  - Valida username único
  - event: Form submit event

handleLogout()
  - Faz logout do usuário

loadLeaderboard()
  - Carrega top 10 jogadores
  - Atualiza UI

incrementGoalCount()
  - Incrementa contador de golos
  - Chamada pelo Godot via window.onGoalScored()
  - Só funciona se usuário logado

showLoginForm()
  - Mostra formulário de login

showRegisterForm()
  - Mostra formulário de registro

setScoringPlayer(slot)
  - Define qual jogador autenticado recebe o próximo golo (slot: 'player1' ou 'player2')

openPlayerLogin(slot)
  - Abre o modal já selecionando o jogador indicado
*/

// ==========================================
// CSS CLASSES REFERENCE
// ==========================================

/*
.auth-container
  - Container do botão de auth no header

.auth-btn
  - Botão ENTRAR/SAIR

.user-display
  - Mostra username do usuário logado

.leaderboard-section
  - Container da leaderboard (sticky)

.leaderboard-item
  - Item individual da leaderboard

.leaderboard-item.current-user
  - Destaque do usuário atual

.auth-modal
  - Modal de login/registro

.auth-form
  - Formulário dentro do modal

.auth-input
  - Input fields

.auth-submit-btn
  - Botão de submit do formulário
*/
