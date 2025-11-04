# 📝 Changelog - Sistema de Autenticação e Leaderboard

## Versão 2.1.0 - Autenticação Dual (2025-10-09)

### ✨ Novos Recursos
- 🔐 Fluxo de autenticação sequencial para dois jogadores (Jogador 1 e Jogador 2)
- 👥 Cartões interativos no header com estado de cada jogador
- 🪪 Identificação visual no leaderboard com badges P1/P2 e destaque por slot
- 🎯 Suporte a seleção de jogador ativo via `window.setScoringPlayer()`

### 🔄 Alterações Técnicas
- ♻️ Reset automático das sessões antigas ao migrar para o novo sistema
- 🧩 Clientes Supabase dedicados por jogador com storage isolado
- 🧮 Atualizações nos totais de golos respeitando o jogador ativo
- 🛠️ `CONFIG.js` atualizado com instruções para o novo fluxo

### 🖌️ Ajustes de UI/UX
- 🎛️ Responsive layout dos cartões de jogador em mobile
- 🏷️ Badges Pixel Art na tabela de classificação para cada jogador autenticado
- 🔔 Mensagens de aviso destacando jogador pendente de autenticação

### 🧪 Checklist
- Dois logins consecutivos sem recarregar a página ✅
- Logout completo limpa ambos os jogadores ✅
- Leaderboard destaca corretamente os dois jogadores autenticados ✅
- Incremento de golo funciona para o jogador ativo ✅

## Versão 2.0.0 - Sistema de Auth & Leaderboard (2025-10-08)

### ✨ Novos Recursos

#### Sistema de Autenticação
- ✅ Adicionado sistema completo de login/registro
- ✅ Modal de autenticação com design pixel art
- ✅ Validação de username único
- ✅ Sessão persistente (auto-login)
- ✅ Botão de logout
- ✅ Display do username no header quando logado
- ✅ Login opcional - jogo funciona sem autenticação

#### Leaderboard (Tabela de Classificação)
- ✅ Ranking dos top 10 jogadores
- ✅ Ordenação por número de golos
- ✅ Medalhas para top 3 (🥇🥈🥉)
- ✅ Destaque visual do jogador atual
- ✅ Atualização automática a cada 30 segundos
- ✅ Design responsivo (desktop e mobile)
- ✅ Posicionamento sticky no desktop
- ✅ Contador de golos em tempo real

#### Integração Backend (Supabase)
- ✅ Banco de dados PostgreSQL configurado
- ✅ Tabela `profiles` com usuários e estatísticas
- ✅ Row Level Security (RLS) implementado
- ✅ Políticas de segurança otimizadas
- ✅ Triggers automáticos para criação de perfil
- ✅ Índices para performance

#### Integração com Godot
- ✅ JavaScriptBridge para comunicação JS ↔ Godot
- ✅ Função `onGoalScored()` global
- ✅ Modificações em `Mapa_Treino.gd`
- ✅ Modificações em `mapa_1v1.gd`
- ✅ Contagem automática de golos quando logado

### 🎨 Melhorias de Design

#### CSS
- ✅ Novos estilos para auth-container
- ✅ Estilos para auth-modal e formulários
- ✅ Estilos para leaderboard-section
- ✅ Animações e transições suaves
- ✅ Design pixel art consistente
- ✅ Responsividade mobile aprimorada
- ✅ Grid layout para container principal

#### HTML
- ✅ Estrutura reorganizada com grid layout
- ✅ Modal de autenticação adicionado
- ✅ Seção de leaderboard lateral
- ✅ Botão de auth no header
- ✅ Display de usuário logado
- ✅ Carregamento da biblioteca Supabase via CDN

### 📁 Novos Arquivos

#### JavaScript
- `auth.js` - Lógica de autenticação e comunicação com Supabase
- `CONFIG.js` - Configurações e documentação de desenvolvimento

#### Documentação
- `README_AUTH.md` - Documentação técnica do sistema
- `GUIA_USUARIO.md` - Guia para usuários finais
- `CHANGELOG.md` - Este arquivo

### 🔧 Modificações em Arquivos Existentes

#### HTML
**Hoquei 2D.html**
- Adicionado botão de autenticação no header
- Adicionado display de username
- Adicionado modal de auth
- Adicionado seção de leaderboard
- Reestruturado layout com CSS Grid
- Adicionado carregamento do Supabase JS
- Adicionado carregamento do auth.js
- Adicionado estilos CSS para auth e leaderboard

#### GDScript
**Campos/Mapa_Treino.gd**
- Adicionado chamada JavaScriptBridge em `_on_baliza_esquerda_area_entered()`
- Adicionado chamada JavaScriptBridge em `_on_baliza_direita_area_entered()`

**Campos/mapa_1v1.gd**
- Adicionado chamada JavaScriptBridge em `_on_baliza_esquerda_area_entered()`
- Adicionado chamada JavaScriptBridge em `_on_baliza_direita_area_entered()`

### 🔐 Segurança

#### Implementações
- ✅ Row Level Security habilitado na tabela profiles
- ✅ Política: "Profiles are viewable by everyone" (SELECT)
- ✅ Política: "Users can insert own profile" (INSERT)
- ✅ Política: "Users can update own profile" (UPDATE)
- ✅ Funções com search_path seguro
- ✅ Políticas RLS otimizadas para performance
- ✅ Validação de dados no frontend e backend
- ✅ Proteção contra SQL injection via prepared statements

#### Warnings Corrigidos
- ✅ Function search_path mutable (handle_updated_at)
- ✅ Function search_path mutable (handle_new_user)
- ✅ Auth RLS InitPlan optimization (INSERT policy)
- ✅ Auth RLS InitPlan optimization (UPDATE policy)

### 🚀 Performance

#### Otimizações
- ✅ Índices criados para username e total_goals
- ✅ Políticas RLS otimizadas com subqueries
- ✅ Leaderboard com limit de 10 registros
- ✅ Auto-refresh inteligente (30s)
- ✅ Queries preparadas e otimizadas

### 📱 Responsividade

#### Mobile
- ✅ Leaderboard movida para o topo em mobile
- ✅ Modal de auth adaptável
- ✅ Botões e inputs touch-friendly
- ✅ Grid layout responsivo
- ✅ Fontes escaláveis

#### Desktop
- ✅ Leaderboard sticky à direita
- ✅ Layout em grid (main-content + leaderboard)
- ✅ Hover effects nos elementos interativos

### 🐛 Bugs Conhecidos
- Nenhum bug crítico identificado

### 🔮 Roadmap Futuro

#### Próximas Features
- [ ] Sistema de recuperação de senha
- [ ] Estatísticas detalhadas (vitórias, derrotas, etc.)
- [ ] Histórico de partidas
- [ ] Rankings semanais/mensais
- [ ] Sistema de achievements
- [ ] Perfis de jogador com avatar
- [ ] Modo de jogo competitivo com matchmaking
- [ ] Chat/comentários
- [ ] Compartilhamento social

#### Melhorias Técnicas
- [ ] Testes automatizados
- [ ] CI/CD pipeline
- [ ] Monitoramento de erros (Sentry)
- [ ] Analytics (posthog/mixpanel)
- [ ] PWA support
- [ ] Offline mode

### 📊 Estatísticas

#### Código Adicionado
- ~450 linhas de CSS
- ~300 linhas de JavaScript
- ~100 linhas de HTML
- ~20 linhas de GDScript
- ~500 linhas de documentação

#### Base de Dados
- 1 tabela nova (profiles)
- 2 índices
- 3 políticas RLS
- 2 triggers
- 2 funções

### 🙏 Agradecimentos

Desenvolvido com dedicação para proporcionar a melhor experiência de jogo competitivo em Hóquei 2D!

---

**Data de Release:** 08 de Outubro de 2025  
**Versão:** 2.0.0  
**Status:** ✅ Pronto para Produção
