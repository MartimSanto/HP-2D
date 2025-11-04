// Supabase configuration
const SUPABASE_URL = 'https://luvrncpemfpwwtovoiwr.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imx1dnJuY3BlbWZwd3d0b3ZvaXdyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTk3Mjk5MDgsImV4cCI6MjA3NTMwNTkwOH0.LBvqwQEwfsgSo7X1kgpMmdx9t6CvRlMuKtPatDLpNBQ';

const supabaseLib = window.supabase;

const ADMIN_EMAIL = 'admin@gmail.com';
const ADMIN_DEFAULT_PASSWORD = 'admin';
const ADMIN_DEFAULT_USERNAME = 'Administrador';

const presenceState = {
    watcherChannel: null,
    watcherKey: (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
        ? `observer-${crypto.randomUUID()}`
        : `observer-${Math.random().toString(36).slice(2)}`,
    playerChannels: {
        player1: null,
        player2: null,
    },
};

const adminState = {
    slot: null,
    initialized: false,
    users: new Map(),
    onlineUsers: [],
    isPanelOpen: false,
    refreshInProgress: false,
};

let ensureAdminPromise = null;

// Public client (no session persistence) for shared reads such as leaderboard
const publicSupabase = supabaseLib.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
        persistSession: false,
    },
});

const PLAYER_SLOTS = ['player1', 'player2'];
const PLAYER_LABELS = {
    player1: 'Jogador 1',
    player2: 'Jogador 2',
};
const PLAYER_DOM = {
    player1: { card: 'player1Card', name: 'player1Name', status: 'player1Status' },
    player2: { card: 'player2Card', name: 'player2Name', status: 'player2Status' },
};

const STORAGE_PREFIX = 'player';
const MIGRATION_FLAG_KEY = 'auth-migration-v2';

const playerState = {
    player1: { client: null, session: null, profile: null, presenceChannel: null, isAdmin: false },
    player2: { client: null, session: null, profile: null, presenceChannel: null, isAdmin: false },
};

let activePlayerSlot = null;
let activeAuthMode = 'login';
let activeScoringPlayer = 'player1';
let leaderboardIntervalId = null;

function createPlayerStorage(slot) {
    const prefix = `${STORAGE_PREFIX}-${slot}`;
    return {
        getItem(key) {
            return Promise.resolve(localStorage.getItem(`${prefix}-${key}`));
        },
        setItem(key, value) {
            localStorage.setItem(`${prefix}-${key}`, value);
            return Promise.resolve();
        },
        removeItem(key) {
            localStorage.removeItem(`${prefix}-${key}`);
            return Promise.resolve();
        },
    };
}

function getPlayerClient(slot) {
    if (!playerState[slot]) {
        throw new Error(`Slot desconhecido: ${slot}`);
    }

    if (!playerState[slot].client) {
        playerState[slot].client = supabaseLib.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
            auth: {
                persistSession: true,
                autoRefreshToken: true,
                storageKey: `${STORAGE_PREFIX}-${slot}`,
                storage: createPlayerStorage(slot),
            },
        });

        playerState[slot].client.auth.onAuthStateChange((event, session) => {
            if (session) {
                playerState[slot].session = session;
                loadPlayerProfile(slot);
            } else {
                playerState[slot].session = null;
                playerState[slot].profile = null;
            }
            updateAuthUI();
        });
    }

    return playerState[slot].client;
}

async function runLegacySessionReset() {
    if (localStorage.getItem(MIGRATION_FLAG_KEY)) {
        return;
    }

    try {
        const legacyClient = supabaseLib.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
        await legacyClient.auth.signOut();
    } catch (error) {
        console.warn('Não foi possível terminar sessão legada:', error);
    }

    try {
        localStorage.removeItem('supabase.auth.token');
    } catch (error) {
        console.warn('Não foi possível limpar sessão legada no storage padrão:', error);
    }

    PLAYER_SLOTS.forEach((slot) => {
        try {
            localStorage.removeItem(`${STORAGE_PREFIX}-${slot}`);
            localStorage.removeItem(`${STORAGE_PREFIX}-${slot}-supabase.auth.token`);
            localStorage.removeItem(`${STORAGE_PREFIX}-${slot}-${STORAGE_PREFIX}-${slot}`);
        } catch (error) {
            console.warn(`Não foi possível limpar sessão antiga para ${slot}:`, error);
        }
    });

    localStorage.setItem(MIGRATION_FLAG_KEY, String(Date.now()));
}

async function restorePlayerSession(slot) {
    const client = getPlayerClient(slot);
    const { data } = await client.auth.getSession();
    if (data && data.session) {
        playerState[slot].session = data.session;
        await loadPlayerProfile(slot);
        const isAdmin = detectAdmin(data.session);
        playerState[slot].isAdmin = isAdmin;
        if (isAdmin) {
            handleAdminLogin(slot);
        }
        await trackPlayerPresence(slot);
    }
}

async function loadPlayerProfile(slot) {
    const client = getPlayerClient(slot);
    const session = playerState[slot].session;
    if (!session) {
        console.warn(`[${slot}] Sem sessão para carregar perfil`);
        return;
    }

    console.log(`[${slot}] Carregando perfil para user ID:`, session.user.id);

    const { data, error } = await client
        .from('profiles')
        .select('id, username, total_goals, created_at')
        .eq('id', session.user.id)
        .single();

    if (error) {
        console.error(`[${slot}] Erro ao carregar perfil:`, error);
        
        // Se o perfil não existe, cria um automaticamente
        if (error.code === 'PGRST116') {
            console.log(`[${slot}] Perfil não encontrado, criando...`);
            const email = session.user.email || session.user.user_metadata?.email || 'sem-email';
            const username = session.user.user_metadata?.username || email.split('@')[0];
            
            const { data: newProfile, error: insertError } = await client
                .from('profiles')
                .insert([{
                    id: session.user.id,
                    username: username,
                    total_goals: 0
                }])
                .select()
                .single();
            
            if (insertError) {
                console.error(`[${slot}] Erro ao criar perfil:`, insertError);
                alert(`Erro ao criar perfil: ${insertError.message}\n\nTente fazer logout e login novamente.`);
                return;
            }
            
            console.log(`[${slot}] Perfil criado com sucesso:`, newProfile);
            playerState[slot].profile = newProfile;
            updateAuthUI();
            return;
        }
        
        alert(`Erro ao carregar perfil: ${error.message}\n\nTente fazer logout e login novamente.`);
        return;
    }

    console.log(`[${slot}] Perfil carregado:`, data);
    playerState[slot].profile = data;
    updateAuthUI();
}

function getNextLoginSlot() {
    for (const slot of PLAYER_SLOTS) {
        if (!playerState[slot].profile) {
            return slot;
        }
    }
    return null;
}

function playersAuthenticatedCount() {
    return PLAYER_SLOTS.reduce((count, slot) => (playerState[slot].profile ? count + 1 : count), 0);
}

function updateAuthUI() {
    PLAYER_SLOTS.forEach(updatePlayerDisplay);
    updateAuthButtonState();
    updateAdminUIVisibility();
}

function updatePlayerDisplay(slot) {
    const dom = PLAYER_DOM[slot];
    if (!dom) return;

    const card = document.getElementById(dom.card);
    const nameElement = document.getElementById(dom.name);
    const statusElement = document.getElementById(dom.status);
    const profile = playerState[slot].profile;

    if (!card || !nameElement || !statusElement) return;

    if (profile) {
        const isAdminSlot = playerState[slot].isAdmin || (profile.username && profile.username.toLowerCase() === ADMIN_DEFAULT_USERNAME.toLowerCase());
        if (isAdminSlot) {
            nameElement.textContent = profile.username || ADMIN_DEFAULT_USERNAME;
            statusElement.textContent = 'Conta admin ativa';
        } else {
            const goals = typeof profile.total_goals === 'number' ? profile.total_goals : 0;
            nameElement.textContent = profile.username || 'Jogador';
            statusElement.textContent = `Pronto • Golos: ${goals}`;
        }
        statusElement.classList.remove('is-warning');
        statusElement.classList.add('is-action');
        card.classList.add('is-ready');
        card.style.pointerEvents = 'auto';
        card.style.opacity = '1';
        card.style.display = 'flex';
    } else {
        // Verifica se há admin logado em algum slot
        const adminLoggedIn = PLAYER_SLOTS.some(s => s !== slot && playerState[s].isAdmin);
        
        if (adminLoggedIn) {
            // Esconde completamente este slot se admin estiver logado
            card.style.display = 'none';
        } else {
            const nextSlot = getNextLoginSlot();
            const shouldWarn = nextSlot === slot && playersAuthenticatedCount() > 0;
            // Slot disponível para login
            nameElement.textContent = 'Disponível';
            statusElement.textContent = shouldWarn ? 'Falta autenticar este jogador' : 'Clique para entrar';
            statusElement.classList.toggle('is-warning', shouldWarn);
            statusElement.classList.toggle('is-action', !shouldWarn);
            card.classList.remove('is-ready');
            card.style.pointerEvents = 'auto';
            card.style.opacity = '1';
            card.style.display = 'flex';
        }
    }

    card.classList.toggle('is-active', profile && slot === activeScoringPlayer);
}

function updateAuthButtonState() {
    const authButton = document.getElementById('authButton');
    if (!authButton) return;

    const authenticatedCount = playersAuthenticatedCount();
    const hasAdmin = PLAYER_SLOTS.some(s => playerState[s].isAdmin);
    
    if (authenticatedCount === PLAYER_SLOTS.length || hasAdmin) {
        authButton.textContent = 'TERMINAR SESSÕES';
        authButton.onclick = handleLogoutAll;
    } else if (authenticatedCount > 0) {
        authButton.textContent = 'ENTRAR';
        authButton.onclick = () => openAuthModal();
    } else {
        authButton.textContent = 'ENTRAR';
        authButton.onclick = () => openAuthModal();
    }
}

function detectAdmin(session) {
    if (!session || !session.user) {
        return false;
    }

    const email = session.user.email || session.user.user_metadata?.email;
    if (email && email.toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
        return true;
    }

    const role = session.user.user_metadata?.role || session.user.user_metadata?.role_name;
    if (typeof role === 'string' && role.toLowerCase() === 'admin') {
        return true;
    }

    const isAdminMeta = session.user.user_metadata?.is_admin;
    if (typeof isAdminMeta === 'boolean') {
        return isAdminMeta;
    }

    return false;
}

function handleAdminLogin(slot) {
    adminState.slot = slot;
    updateAdminUIVisibility();
    enforceAdminNoGoals(slot).catch((error) => {
        console.warn('Não foi possível garantir que o admin tenha 0 golos:', error);
    });
    if (adminState.isPanelOpen) {
        refreshAdminPanelData();
    }
}

function handleAdminLogout(slot) {
    if (adminState.slot !== slot) {
        return;
    }

    adminState.slot = null;
    adminState.users.clear();
    adminState.onlineUsers = [];
    if (adminState.isPanelOpen) {
        closeAdminPanel();
    } else {
        renderAdminUsersList([]);
        renderAdminOnlineList();
    }
    updateAdminUIVisibility();
}

async function enforceAdminNoGoals(slot) {
    const session = playerState[slot]?.session;
    const profile = playerState[slot]?.profile;

    if (!session || !profile) {
        return;
    }

    const currentGoals = typeof profile.total_goals === 'number' ? profile.total_goals : 0;
    if (currentGoals === 0) {
        return;
    }

    const client = getPlayerClient(slot);

    try {
        const { data, error } = await client
            .from('profiles')
            .update({ total_goals: 0 })
            .eq('id', session.user.id)
            .select('id, total_goals')
            .single();

        if (error) {
            throw error;
        }

        playerState[slot].profile = {
            ...profile,
            total_goals: typeof data?.total_goals === 'number' ? data.total_goals : 0,
        };

        updatePlayerDisplay(slot);
        await refreshPresenceForSlot(slot);
    } catch (error) {
        console.warn('[admin] Falha ao atualizar golos do admin para 0:', error);
    }
}

function updateAdminUIVisibility() {
    const trigger = document.getElementById('adminPanelTrigger');
    const nameElement = document.getElementById('adminPanelTriggerName');

    if (!trigger) {
        return;
    }

    if (adminState.slot) {
        trigger.style.display = 'flex';
        if (nameElement) {
            const profile = playerState[adminState.slot]?.profile;
            nameElement.textContent = profile?.username || ADMIN_DEFAULT_USERNAME;
        }
    } else {
        trigger.style.display = 'none';
    }
}

async function ensureAdminAccount() {
    if (ensureAdminPromise) {
        return ensureAdminPromise;
    }

    ensureAdminPromise = (async () => {
        try {
            const bootstrapClient = supabaseLib.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
                auth: {
                    persistSession: false,
                },
            });

            const { data: loginData, error: loginError } = await bootstrapClient.auth.signInWithPassword({
                email: ADMIN_EMAIL,
                password: ADMIN_DEFAULT_PASSWORD,
            });

            if (!loginError && loginData?.user) {
                return;
            }

            if (loginError && loginError.message && !loginError.message.toLowerCase().includes('invalid login credentials')) {
                console.warn('[admin] Falha ao validar conta admin:', loginError);
                return;
            }

            const { data: signupData, error: signupError } = await bootstrapClient.auth.signUp({
                email: ADMIN_EMAIL,
                password: ADMIN_DEFAULT_PASSWORD,
                options: {
                    data: {
                        username: ADMIN_DEFAULT_USERNAME,
                        role: 'admin',
                        is_admin: true,
                    },
                },
            });

            if (signupError && !String(signupError.message || '').toLowerCase().includes('registered')) {
                console.warn('[admin] Falha ao criar conta admin automaticamente:', signupError);
            } else if (signupData?.user) {
                console.info('[admin] Conta admin criada/verificada. Verifique a confirmação de email se necessário.');
            }
        } catch (error) {
            console.warn('[admin] Não foi possível garantir a existência da conta admin:', error);
        }
    })();

    return ensureAdminPromise;
}

function setupPresenceWatcher() {
    if (presenceState.watcherChannel) {
        return;
    }

    const channel = publicSupabase.channel('online-users', {
        config: {
            presence: {
                key: presenceState.watcherKey,
            },
        },
    });

    channel.on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState() || {};
        const onlineUsers = [];

        Object.keys(state).forEach((key) => {
            const entries = state[key];
            if (Array.isArray(entries)) {
                entries.forEach((entry) => {
                    onlineUsers.push(entry);
                });
            }
        });

        adminState.onlineUsers = onlineUsers;
        renderAdminOnlineList();
    });

    channel.subscribe();
    presenceState.watcherChannel = channel;
}

async function refreshPresenceForSlot(slot) {
    const channel = playerState[slot]?.presenceChannel;
    const session = playerState[slot]?.session;
    const profile = playerState[slot]?.profile;

    if (!channel || !session || !profile) {
        return;
    }

    try {
        await channel.track({
            user_id: session.user.id,
            username: profile.username,
            email: session.user.email || '',
            total_goals: typeof profile.total_goals === 'number' ? profile.total_goals : 0,
            slot,
            updated_at: new Date().toISOString(),
            created_at: profile.created_at,
        });
    } catch (error) {
        console.warn(`[presence] Não foi possível atualizar presença para ${slot}:`, error);
    }
}

async function trackPlayerPresence(slot) {
    const session = playerState[slot]?.session;
    const profile = playerState[slot]?.profile;

    if (!session || !profile) {
        return;
    }

    if (playerState[slot].presenceChannel) {
        await refreshPresenceForSlot(slot);
        return;
    }

    const client = getPlayerClient(slot);
    const channel = client.channel('online-users', {
        config: {
            presence: {
                key: session.user.id,
            },
        },
    });

    channel.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
            await refreshPresenceForSlot(slot);
        }
    });

    playerState[slot].presenceChannel = channel;
}

async function untrackPlayerPresence(slot) {
    const channel = playerState[slot]?.presenceChannel;
    if (!channel) {
        return;
    }

    try {
        await channel.untrack();
    } catch (error) {
        console.warn(`[presence] Falha ao remover presença de ${slot}:`, error);
    }

    try {
        await channel.unsubscribe();
    } catch (error) {
        console.warn(`[presence] Falha ao terminar canal de ${slot}:`, error);
    }

    playerState[slot].presenceChannel = null;
}

function initAdminUI() {
    if (adminState.initialized) {
        return;
    }

    adminState.initialized = true;

    const usersList = document.getElementById('adminUsersList');
    if (usersList) {
        usersList.addEventListener('click', handleAdminListClick);
    }

    const refreshButton = document.getElementById('adminRefreshButton');
    if (refreshButton) {
        refreshButton.addEventListener('click', () => {
            refreshAdminPanelData();
        });
    }

    const adminPanel = document.getElementById('adminPanel');
    if (adminPanel) {
        adminPanel.addEventListener('click', (event) => {
            if (event.target === adminPanel) {
                closeAdminPanel();
            }
        });
    }

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && adminState.isPanelOpen) {
            closeAdminPanel();
        }
    });

    renderAdminOnlineList();
    renderAdminUsersList([]);
}

function openAdminPanel() {
    if (!adminState.slot) {
        showAdminFeedback('É necessário iniciar sessão como admin para abrir o painel.', 'error');
        return;
    }

    const panel = document.getElementById('adminPanel');
    if (!panel) {
        return;
    }

    panel.classList.add('is-visible');
    adminState.isPanelOpen = true;
    showAdminFeedback('');
    renderAdminOnlineList();
    renderAdminUsersList(Array.from(adminState.users.values()));
    refreshAdminPanelData();
}

function closeAdminPanel() {
    const panel = document.getElementById('adminPanel');
    if (!panel) {
        return;
    }

    panel.classList.remove('is-visible');
    adminState.isPanelOpen = false;
}

async function refreshAdminPanelData() {
    if (!adminState.slot || adminState.refreshInProgress) {
        return;
    }

    adminState.refreshInProgress = true;
    showAdminLoading(true);

    try {
        const users = await loadAdminUsers();
        renderAdminUsersList(users);
        renderAdminOnlineList();
    } finally {
        adminState.refreshInProgress = false;
        showAdminLoading(false);
    }
}

function showAdminLoading(isLoading) {
    const loadingEl = document.getElementById('adminLoading');
    if (!loadingEl) {
        return;
    }

    loadingEl.style.display = isLoading ? 'block' : 'none';
}

async function loadAdminUsers() {
    const slot = adminState.slot;
    if (!slot) {
        adminState.users.clear();
        return [];
    }

    const client = getPlayerClient(slot);

    const selectColumns = 'id, username, total_goals, updated_at, created_at, email';
    try {
        const { data, error } = await client
            .from('profiles')
            .select(selectColumns)
            .order('total_goals', { ascending: false })
            .order('username', { ascending: true });

        if (error) {
            if (error.message && /column .*email/i.test(error.message)) {
                const fallback = await client
                    .from('profiles')
                    .select('id, username, total_goals, updated_at, created_at')
                    .order('total_goals', { ascending: false })
                    .order('username', { ascending: true });

                if (fallback.error) {
                    throw fallback.error;
                }

                const usersFallback = Array.isArray(fallback.data) ? fallback.data : [];
                adminState.users = new Map(usersFallback.map((user) => [user.id, user]));
                return usersFallback;
            }

            throw error;
        }

        const users = Array.isArray(data) ? data : [];
        adminState.users = new Map(users.map((user) => [user.id, user]));
        return users;
    } catch (error) {
        console.error('Erro ao carregar utilizadores para o painel do admin:', error);
        showAdminFeedback('Não foi possível carregar os jogadores. Verifique as permissões no Supabase.', 'error');
        adminState.users = new Map();
        return [];
    }
}

function renderAdminUsersList(users) {
    const listEl = document.getElementById('adminUsersList');

    if (!listEl) {
        return;
    }

    // Filtrar o admin da lista de jogadores
    let filteredUsers = Array.isArray(users) ? [...users] : [];
    filteredUsers = filteredUsers.filter(user => {
        const isAdminUser = user.email && user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase();
        return !isAdminUser;
    });

    // Ordenar por golos e username
    filteredUsers.sort((a, b) => {
        const goalsA = typeof a.total_goals === 'number' ? a.total_goals : 0;
        const goalsB = typeof b.total_goals === 'number' ? b.total_goals : 0;
        if (goalsA === goalsB) {
            return (a.username || '').localeCompare(b.username || '');
        }
        return goalsB - goalsA;
    });

    if (filteredUsers.length === 0) {
        listEl.innerHTML = '<div class="admin-empty">Nenhum jogador encontrado.</div>';
        return;
    }

    const rows = filteredUsers.map((user) => {
        const goals = typeof user.total_goals === 'number' ? user.total_goals : 0;
        const email = user.email ? escapeHtml(user.email) : 'Email indisponível';
        const username = user.username ? escapeHtml(user.username) : 'Sem nome';
        const userIdSafe = escapeHtml(user.id || '');

        return `
            <div class="admin-user">
                <div class="admin-user-info">
                    <span class="admin-user-name">${username}</span>
                    <span class="admin-user-email">${email}</span>
                </div>
                <div class="admin-user-goals">
                    <span class="admin-user-goals-label">Golos</span>
                    <span class="admin-user-goals-value" data-user-id="${userIdSafe}">${goals}</span>
                </div>
                <div class="admin-user-actions">
                    <button type="button" class="admin-action-btn" data-action="decrement" data-user-id="${userIdSafe}" data-username="${escapeHtml(user.username || '')}">-1</button>
                    <button type="button" class="admin-action-btn" data-action="increment" data-user-id="${userIdSafe}" data-username="${escapeHtml(user.username || '')}">+1</button>
                    <button type="button" class="admin-action-btn danger" data-action="delete" data-user-id="${userIdSafe}" data-username="${escapeHtml(user.username || '')}">Eliminar</button>
                </div>
            </div>
        `;
    });

    listEl.innerHTML = rows.join('');
}

function renderAdminOnlineList() {
    const listEl = document.getElementById('adminOnlineList');

    if (!listEl) {
        return;
    }

    const onlineUsers = Array.isArray(adminState.onlineUsers) ? adminState.onlineUsers : [];
    const adminUsers = onlineUsers.filter(entry => entry.email === ADMIN_EMAIL);

    if (adminUsers.length === 0) {
        listEl.innerHTML = '<div class="admin-empty">Nenhum utilizador online neste momento.</div>';
        return;
    }

    const rows = adminUsers.map((entry) => {
        const username = entry.username ? escapeHtml(entry.username) : 'Sem nome';
        const email = entry.email ? escapeHtml(entry.email) : 'Email indisponível';
        let accountAge = '';
        if (entry.created_at) {
            const created = new Date(entry.created_at);
            if (!Number.isNaN(created.getTime())) {
                const now = new Date();
                const diffMs = now - created;
                const diffSec = Math.floor(diffMs / 1000);
                const hours = Math.floor(diffSec / 3600);
                const minutes = Math.floor((diffSec % 3600) / 60);
                const seconds = diffSec % 60;
                accountAge = `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
            }
        }

        return `
            <div class="admin-online-item">
                <div class="admin-online-main">
                    <span class="admin-online-name">${username}</span>
                    <span class="admin-online-email">${email}</span>
                </div>
                <div class="admin-online-meta">
                    <span class="admin-online-time">${accountAge}</span>
                </div>
            </div>
        `;
    });

    listEl.innerHTML = rows.join('');

    // Update every second
    if (!window.adminOnlineUpdateInterval) {
        window.adminOnlineUpdateInterval = setInterval(() => {
            if (adminState.isPanelOpen) {
                renderAdminOnlineList();
            } else {
                clearInterval(window.adminOnlineUpdateInterval);
                window.adminOnlineUpdateInterval = null;
            }
        }, 1000);
    }
}

function showAdminFeedback(message, type = 'info') {
    const feedbackEl = document.getElementById('adminFeedback');
    if (!feedbackEl) {
        return;
    }

    feedbackEl.textContent = message || '';
    feedbackEl.classList.remove('is-error', 'is-success', 'is-info');

    if (!message) {
        feedbackEl.style.display = 'none';
        return;
    }

    feedbackEl.style.display = 'block';

    if (type === 'error') {
        feedbackEl.classList.add('is-error');
    } else if (type === 'success') {
        feedbackEl.classList.add('is-success');
    } else {
        feedbackEl.classList.add('is-info');
    }
}

function handleAdminListClick(event) {
    const target = event.target;
    if (!(target instanceof HTMLElement)) {
        return;
    }

    const action = target.dataset.action;
    const userId = target.dataset.userId;
    const username = target.dataset.username || '';

    if (!action || !userId) {
        return;
    }

    if (action === 'increment') {
        adjustUserGoals(userId, 1);
    } else if (action === 'decrement') {
        adjustUserGoals(userId, -1);
    } else if (action === 'delete') {
        const confirmed = window.confirm(`Tem a certeza que deseja eliminar ${username || 'este utilizador'}? Esta ação não pode ser desfeita.`);
        if (confirmed) {
            deleteUser(userId, username);
        }
    }
}

async function adjustUserGoals(userId, delta) {
    const slot = adminState.slot;
    if (!slot || !adminState.users.has(userId)) {
        showAdminFeedback('Jogador não encontrado ou sem permissões suficientes.', 'error');
        return;
    }

    const target = adminState.users.get(userId);
    const isTargetAdmin = target && ((target.email && target.email.toLowerCase() === ADMIN_EMAIL.toLowerCase())
        || (target.username && target.username.toLowerCase() === ADMIN_DEFAULT_USERNAME.toLowerCase()));

    if (isTargetAdmin) {
        showAdminFeedback('A conta admin não participa no ranking.', 'info');
        return;
    }

    const currentGoals = typeof target.total_goals === 'number' ? target.total_goals : 0;
    const targetGoals = Math.max(0, currentGoals + delta);

    const client = getPlayerClient(slot);

    try {
        const { data, error } = await client
            .from('profiles')
            .update({ total_goals: targetGoals })
            .eq('id', userId)
            .select('id, total_goals')
            .single();

        if (error) {
            throw error;
        }

        const newGoals = typeof data?.total_goals === 'number' ? data.total_goals : targetGoals;
        adminState.users.set(userId, { ...target, total_goals: newGoals });
        renderAdminUsersList(Array.from(adminState.users.values()));
        showAdminFeedback(`Golos de ${target.username || 'jogador'} atualizados para ${newGoals}.`, 'success');
        await loadLeaderboard();
    } catch (error) {
        console.error('Erro ao atualizar golos via painel admin:', error);
        showAdminFeedback('Não foi possível atualizar os golos. Verifique as políticas RLS no Supabase.', 'error');
    }
}

async function deleteUser(userId, username) {
    const slot = adminState.slot;
    if (!slot || !adminState.users.has(userId)) {
        showAdminFeedback('Jogador não encontrado ou sem permissões suficientes.', 'error');
        return;
    }

    const client = getPlayerClient(slot);
    const target = adminState.users.get(userId);
    const isTargetAdmin = target && ((target.email && target.email.toLowerCase() === ADMIN_EMAIL.toLowerCase())
        || (target.username && target.username.toLowerCase() === ADMIN_DEFAULT_USERNAME.toLowerCase()));

    if (isTargetAdmin) {
        showAdminFeedback('Não é possível eliminar a conta admin.', 'info');
        return;
    }

    try {
        const { error } = await client
            .from('profiles')
            .delete()
            .eq('id', userId);

        if (error) {
            throw error;
        }

        adminState.users.delete(userId);
        renderAdminUsersList(Array.from(adminState.users.values()));
        showAdminFeedback(`${username || 'Jogador'} removido da tabela de perfis. Para impedir o acesso, remova também o utilizador em Authentication > Users.`, 'info');
        await loadLeaderboard();
    } catch (error) {
        console.error('Erro ao eliminar utilizador via painel admin:', error);
        showAdminFeedback('Não foi possível eliminar o utilizador. Verifique as permissões no Supabase.', 'error');
    }
}

function escapeHtml(value) {
    if (value === null || value === undefined) {
        return '';
    }

    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function openAuthModal(slot) {
    const modal = document.getElementById('authModal');
    if (!modal) return;

    const targetSlot = slot || getNextLoginSlot() || PLAYER_SLOTS[0];
    
    // Verifica se há admin logado - bloqueia se sim
    const adminLoggedIn = PLAYER_SLOTS.some(s => s !== targetSlot && playerState[s].isAdmin);
    if (adminLoggedIn) {
        const adminSlot = PLAYER_SLOTS.find(s => s !== targetSlot && playerState[s].isAdmin);
        const adminName = playerState[adminSlot]?.profile?.username || 'Admin';
        alert(`❌ Não é possível fazer login.\n\n${adminName} está ativo como administrador.\n\nApenas 1 jogador é permitido quando o admin está logado.`);
        return;
    }
    
    activePlayerSlot = targetSlot;
    modal.style.display = 'flex';

    if (activeAuthMode === 'register') {
        showRegisterForm();
    } else {
        showLoginForm();
    }

    updateAuthFormContext();
}

function closeAuthModal() {
    const modal = document.getElementById('authModal');
    if (!modal) return;

    modal.style.display = 'none';
    activePlayerSlot = null;
    activeAuthMode = 'login';
    clearAuthForms();
}

function showLoginForm() {
    const loginForm = document.getElementById('loginForm');
    const registerForm = document.getElementById('registerForm');
    if (!loginForm || !registerForm) return;

    activeAuthMode = 'login';
    loginForm.style.display = 'block';
    registerForm.style.display = 'none';
    updateAuthFormContext();
}

function showRegisterForm() {
    const loginForm = document.getElementById('loginForm');
    const registerForm = document.getElementById('registerForm');
    if (!loginForm || !registerForm) return;

    activeAuthMode = 'register';
    loginForm.style.display = 'none';
    registerForm.style.display = 'block';
    updateAuthFormContext();
}

function updateAuthFormContext() {
    const slot = activePlayerSlot || getNextLoginSlot() || PLAYER_SLOTS[0];
    const label = PLAYER_LABELS[slot] || '';
    const loginPlayerLabel = document.getElementById('loginPlayerLabel');
    const registerPlayerLabel = document.getElementById('registerPlayerLabel');

    if (loginPlayerLabel) {
        loginPlayerLabel.textContent = label.toUpperCase();
    }
    if (registerPlayerLabel) {
        registerPlayerLabel.textContent = label.toUpperCase();
    }

    const message = buildAuthStepMessage(slot);
    setStepInfoText('loginStepInfo', message);
    setStepInfoText('registerStepInfo', message);
}

function buildAuthStepMessage(slot) {
    if (playerState[slot]?.profile) {
        return `${PLAYER_LABELS[slot]} já está autenticado. Atualize os dados ou termine a sessão se necessário.`;
    }

    if (slot === 'player1') {
        return 'Autentica primeiro o Jogador 1.';
    }

    if (playerState.player1.profile) {
        return 'Jogador 1 pronto! Agora autentica o Jogador 2.';
    }

    return 'Autentica o Jogador 2.';
}

function setStepInfoText(elementId, text) {
    const element = document.getElementById(elementId);
    if (!element) return;

    if (text) {
        element.textContent = text;
        element.style.display = 'block';
    } else {
        element.textContent = '';
        element.style.display = 'none';
    }
}

function clearAuthForms() {
    const loginEmail = document.getElementById('loginEmail');
    const loginPassword = document.getElementById('loginPassword');
    const registerUsername = document.getElementById('registerUsername');
    const registerEmail = document.getElementById('registerEmail');
    const registerPassword = document.getElementById('registerPassword');

    if (loginEmail) loginEmail.value = '';
    if (loginPassword) loginPassword.value = '';
    if (registerUsername) registerUsername.value = '';
    if (registerEmail) registerEmail.value = '';
    if (registerPassword) registerPassword.value = '';

    resetAuthError('loginError');
    resetAuthError('registerError');
}

function resetAuthError(elementId) {
    const element = document.getElementById(elementId);
    if (!element) return;

    element.textContent = '';
    element.style.color = '#cc0000';
}

function setAuthMessage(elementId, message, type = 'error') {
    const element = document.getElementById(elementId);
    if (!element) return;

    element.textContent = message;
    element.style.color = type === 'success' ? 'var(--accent-tan)' : '#cc0000';
}

function isAccountAlreadyLoggedIn(userId) {
    for (const otherSlot of PLAYER_SLOTS) {
        if (otherSlot !== activePlayerSlot && playerState[otherSlot].session) {
            const otherUserId = playerState[otherSlot].session.user?.id;
            if (otherUserId && otherUserId === userId) {
                return true;
            }
        }
    }
    return false;
}

async function handleLogin(event) {
    event.preventDefault();

    const slot = activePlayerSlot || getNextLoginSlot() || PLAYER_SLOTS[0];
    console.log(`[LOGIN] Tentando login no slot: ${slot}`);
    
    const client = getPlayerClient(slot);
    const email = document.getElementById('loginEmail')?.value || '';
    const password = document.getElementById('loginPassword')?.value || '';

    console.log(`[LOGIN] Email:`, email);
    resetAuthError('loginError');

    try {
        console.log(`[LOGIN] Enviando pedido de login...`);
        const { data, error } = await client.auth.signInWithPassword({ email, password });
        
        if (error) {
            console.error(`[LOGIN] Erro no login:`, error);
            throw error;
        }

        console.log(`[LOGIN] Resposta recebida:`, data);

        if (!data.session) {
            console.warn(`[LOGIN] Sem sessão na resposta`);
            setAuthMessage('loginError', 'Não foi possível iniciar sessão com estas credenciais.');
            return;
        }

        const userId = data.session.user?.id;
        console.log(`[LOGIN] User ID:`, userId);
        
        if (isAccountAlreadyLoggedIn(userId)) {
            const otherSlot = PLAYER_SLOTS.find(s => s !== slot);
            console.warn(`[LOGIN] Conta já em uso no ${otherSlot}`);
            setAuthMessage('loginError', `Esta conta já está a ser utilizada por ${PLAYER_LABELS[otherSlot]}. Use outra conta.`);
            return;
        }

        console.log(`[LOGIN] Finalizando autenticação...`);
        await finalizePlayerAuth(slot, data.session);
        
        console.log(`[LOGIN] ✅ Login completo!`);
        setAuthMessage('loginError', `${PLAYER_LABELS[slot]} autenticado com sucesso!`, 'success');
        proceedAfterAuth(slot);
    } catch (error) {
        console.error(`[LOGIN] ❌ Erro no processo de login:`, error);
        setAuthMessage('loginError', error?.message || 'Erro ao iniciar sessão.');
    }
}

async function handleRegister(event) {
    event.preventDefault();

    const slot = activePlayerSlot || getNextLoginSlot() || PLAYER_SLOTS[0];
    const client = getPlayerClient(slot);

    const username = document.getElementById('registerUsername')?.value?.trim() || '';
    const email = document.getElementById('registerEmail')?.value || '';
    const password = document.getElementById('registerPassword')?.value || '';

    resetAuthError('registerError');

    if (username.length < 3) {
        setAuthMessage('registerError', 'Username deve ter pelo menos 3 caracteres.');
        return;
    }

    try {
        const { data: usernameRows, error: usernameError } = await publicSupabase
            .from('profiles')
            .select('username')
            .eq('username', username)
            .limit(1);

        if (usernameError) {
            throw usernameError;
        }

        if (Array.isArray(usernameRows) && usernameRows.length > 0) {
            setAuthMessage('registerError', 'Username já está em uso.');
            return;
        }

        const { data, error } = await client.auth.signUp({
            email,
            password,
            options: {
                data: { username },
            },
        });

        if (error) {
            throw error;
        }

        if (!data.session) {
            const guestId = `guest-${Date.now()}`;
            const guestSession = { user: { id: guestId, user_metadata: { username } } };

            await finalizePlayerAuth(slot, guestSession);
            setAuthMessage('registerError', 'Registo local concluído! Verifique o email para confirmar a conta real mais tarde.', 'success');
            proceedAfterAuth(slot);
            return;
        }

        const userId = data.session.user?.id;
        if (isAccountAlreadyLoggedIn(userId)) {
            const otherSlot = PLAYER_SLOTS.find(s => s !== slot);
            setAuthMessage('registerError', `Esta conta já está a ser utilizada por ${PLAYER_LABELS[otherSlot]}. Use outra conta.`);
            await client.auth.signOut();
            return;
        }

        await finalizePlayerAuth(slot, data.session);
        setAuthMessage('registerError', 'Registo concluído! Sessão iniciada.', 'success');
        proceedAfterAuth(slot);
    } catch (error) {
        setAuthMessage('registerError', error?.message || 'Erro ao registar.');
    }
}

async function finalizePlayerAuth(slot, session) {
    console.log(`[${slot}] Finalizando autenticação...`);
    console.log(`[${slot}] Session:`, session);
    
    // Support local "guest" sessions created when signUp requires email
    // confirmation. Guest sessions have an id like "guest-<timestamp>" and
    // carry the requested username in user_metadata.
    playerState[slot].session = session;
    playerState[slot].isAdmin = false;

    const isGuest = !!(session && session.user && String(session.user.id).startsWith('guest-'));
    console.log(`[${slot}] É guest?`, isGuest);
    
    if (isGuest) {
        const username = session.user.user_metadata?.username || 'Jogador';
        playerState[slot].profile = { username, total_goals: 0, guest: true };
        console.log(`[${slot}] Perfil guest criado:`, playerState[slot].profile);
    } else {
        console.log(`[${slot}] Carregando perfil da base de dados...`);
        await loadPlayerProfile(slot);
    }

    if (!isGuest && detectAdmin(session)) {
        console.log(`[${slot}] Admin detectado!`);
        playerState[slot].isAdmin = true;
        handleAdminLogin(slot);
    }

    if (!playerState[activeScoringPlayer].profile) {
        activeScoringPlayer = slot;
        console.log(`[${slot}] Definido como jogador ativo para pontuação`);
    }

    console.log(`[${slot}] Rastreando presença...`);
    await trackPlayerPresence(slot);
    
    console.log(`[${slot}] Atualizando UI...`);
    updateAuthUI();
    
    console.log(`[${slot}] Carregando leaderboard...`);
    await loadLeaderboard();
    
    console.log(`[${slot}] ✅ Autenticação finalizada com sucesso!`);
    console.log(`[${slot}] Estado final:`, {
        session: !!playerState[slot].session,
        profile: playerState[slot].profile,
        isAdmin: playerState[slot].isAdmin
    });
}

function proceedAfterAuth(slot) {
    // Se for admin, fecha o modal e não permite mais logins
    if (playerState[slot].isAdmin) {
        setTimeout(() => {
            closeAuthModal();
        }, 900);
        return;
    }

    // Se não for admin, permite login do segundo jogador
    const nextSlot = getNextLoginSlot();

    if (nextSlot) {
        setTimeout(() => {
            activePlayerSlot = nextSlot;
            activeAuthMode = 'login';
            clearAuthForms();
            showLoginForm();
        }, 800);
    } else {
        setTimeout(() => {
            closeAuthModal();
        }, 900);
    }
}

async function signOutPlayer(slot) {
    const client = getPlayerClient(slot);

    try {
        await client.auth.signOut();
    } catch (error) {
        console.warn(`Erro ao terminar sessão de ${slot}:`, error);
    }

    playerState[slot].session = null;
    playerState[slot].profile = null;
    playerState[slot].isAdmin = false;
    await untrackPlayerPresence(slot);
    if (adminState.slot === slot) {
        handleAdminLogout(slot);
    }
}

async function handleLogoutAll() {
    closeAuthModal();

    await Promise.all(PLAYER_SLOTS.map(signOutPlayer));

    activeScoringPlayer = PLAYER_SLOTS[0];
    updateAuthUI();
    await loadLeaderboard();
}

function setScoringPlayer(slot) {
    if (!PLAYER_SLOTS.includes(slot)) {
        console.warn('Slot inválido para definir jogador ativo:', slot);
        return;
    }

    if (!playerState[slot].profile) {
        console.warn(`Slot ${slot} ainda não autenticado.`);
        return;
    }

    activeScoringPlayer = slot;
    updateAuthUI();
}

async function incrementGoalCount(slot) {
    const targetSlot = slot && PLAYER_SLOTS.includes(slot) ? slot : activeScoringPlayer;
    const client = getPlayerClient(targetSlot);
    const profile = playerState[targetSlot].profile;

    if (playerState[targetSlot].isAdmin || (profile?.username && profile.username.toLowerCase() === ADMIN_DEFAULT_USERNAME.toLowerCase())) {
        console.log('[auth.js] Ignorando golo para conta admin.');
        return;
    }

    if (!profile) {
        console.log(`Nenhum jogador autenticado no slot ${targetSlot}. Golo não contabilizado.`);
        return;
    }

    try {
        console.log(`[auth.js] incrementGoalCount called for slot=${targetSlot}, username=${profile.username}`);
        const { data, error } = await client.rpc('increment_goal_count');
        if (error) {
            throw error;
        }

        const updatedProfile = Array.isArray(data) ? data[0] : data;
        if (updatedProfile && typeof updatedProfile.total_goals === 'number') {
            playerState[targetSlot].profile = {
                ...profile,
                total_goals: updatedProfile.total_goals,
            };
            updatePlayerDisplay(targetSlot);
            await refreshPresenceForSlot(targetSlot);
        }

        console.log(`[auth.js] increment_goal_count RPC result for slot=${targetSlot}:`, updatedProfile);

        await loadLeaderboard();
    } catch (error) {
        console.error('Erro ao atualizar golos:', error);
    }
}

async function loadLeaderboard() {
    const leaderboardList = document.getElementById('leaderboardListMain');
    if (!leaderboardList) return;

    const { data, error } = await publicSupabase
        .from('profiles')
        .select('username, total_goals')
    .order('total_goals', { ascending: false })
    .limit(15);

    if (error) {
        console.error('Erro ao carregar leaderboard:', error);
        return;
    }

    leaderboardList.innerHTML = '';

    const records = Array.isArray(data) ? data : [];

    const filtered = records.filter((player) => {
        if (!player) return false;
        if (player.username && player.username.toLowerCase() === 'admin') {
            return false;
        }
        return true; merda
    });

    if (filtered.length === 0) {
        leaderboardList.innerHTML = '<div class="leaderboard-empty">Nenhum jogador ainda!</div>';
        return;
    }

    filtered.slice(0, 10).forEach((player, index) => {
        const item = document.createElement('div');
        item.className = 'leaderboard-item';

        const isPlayer1 = player.username === playerState.player1.profile?.username;
        const isPlayer2 = player.username === playerState.player2.profile?.username;

        if (isPlayer1 || isPlayer2) {
            item.classList.add('current-user');
            if (isPlayer1) {
                item.classList.add('current-player1');
            }
            if (isPlayer2) {
                item.classList.add('current-player2');
            }
        }

    const position = index + 1;
        let medal = '';
        if (position === 1) medal = '🥇';
        else if (position === 2) medal = '🥈';
        else if (position === 3) medal = '🥉';

        const badges = [];
        if (isPlayer1) badges.push('<span class="leaderboard-badge badge-player1">P1</span>');
        if (isPlayer2) badges.push('<span class="leaderboard-badge badge-player2">P2</span>');

        item.innerHTML = `
            <span class="leaderboard-position">${medal || position}</span>
            <span class="leaderboard-username">${player.username} ${badges.join(' ')}</span>
            <span class="leaderboard-goals">🏒 ${player.total_goals}</span>
        `;

        leaderboardList.appendChild(item);
    });
}

function startLeaderboardRefresh() {
    if (leaderboardIntervalId) return;
    leaderboardIntervalId = setInterval(loadLeaderboard, 30000);
}

function setupPlayerCardInteractions() {
    PLAYER_SLOTS.forEach((slot) => {
        const dom = PLAYER_DOM[slot];
        const card = document.getElementById(dom.card);
        if (!card) return;

        card.addEventListener('contextmenu', (event) => {
            event.preventDefault();
            if (playerState[slot].profile) {
                setScoringPlayer(slot);
            }
        });
    });
}

async function initAuth() {
    await ensureAdminAccount();
    await runLegacySessionReset();
    setupPresenceWatcher();
    initAdminUI();

    await Promise.all(PLAYER_SLOTS.map(restorePlayerSession));

    updateAuthUI();
    await loadLeaderboard();
    startLeaderboardRefresh();
    setupPlayerCardInteractions();
}

async function openPlayerLogin(slot) {
    // If no slot provided, pick next available
    const target = slot || getNextLoginSlot() || PLAYER_SLOTS[0];

    // If the slot is already authenticated, show a custom pixel-styled confirmation UI
    if (playerState[target] && playerState[target].profile) {
        showSignOutConfirm(target);
        return;
    }

    // Verifica se há admin logado - bloqueia se sim
    const adminLoggedIn = PLAYER_SLOTS.some(s => s !== target && playerState[s].isAdmin);
    if (adminLoggedIn) {
        const adminSlot = PLAYER_SLOTS.find(s => s !== target && playerState[s].isAdmin);
        const adminName = playerState[adminSlot]?.profile?.username || 'Admin';
        alert(`❌ Não é possível fazer login.\n\n${adminName} está ativo como administrador.\n\nApenas 1 jogador é permitido quando o admin está logado.`);
        return;
    }

    // Otherwise open the auth modal to allow login/register
    openAuthModal(target);
}

window.openPlayerLogin = openPlayerLogin;
window.onGoalScored = (slot) => incrementGoalCount(slot);
window.setScoringPlayer = setScoringPlayer;
window.openAdminPanel = openAdminPanel;

// --- Pixel-styled sign-out confirmation modal ---
let _signOutModalInitialized = false;
function createSignOutModal() {
    if (_signOutModalInitialized) return;
    _signOutModalInitialized = true;

    // Basic CSS for a pixel-styled modal injected dynamically
    const css = `
    .pixel-confirm-overlay {
        position: fixed;
        left: 0; top: 0; right: 0; bottom: 0;
        background: rgba(47,27,20,0.85);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 20000;
        image-rendering: pixelated;
        opacity: 0;
        transition: opacity 220ms ease;
        pointer-events: none;
    }
    .pixel-confirm-overlay.active {
        opacity: 1;
        pointer-events: auto;
    }
    .pixel-confirm-box {
        width: 380px;
        max-width: 95%;
        background: linear-gradient(45deg, var(--off-white, #FAF0E6), var(--cream, #F5F5DC));
        border: 6px solid #2F1B14;
        padding: 1.5rem;
        text-align: center;
        box-shadow: 8px 8px 0px rgba(93,64,55,0.9), 12px 12px 0px rgba(101,67,33,0.9);
        font-family: 'VT323', monospace;
        transform-origin: center center;
        transform: scale(0.96) translateY(-6px);
        opacity: 0;
    }

    @keyframes pixelPop {
        0% { transform: scale(0.96) translateY(-6px); opacity: 0; }
        60% { transform: scale(1.03) translateY(0); opacity: 1; }
        100% { transform: scale(1) translateY(0); opacity: 1; }
    }

    .pixel-confirm-overlay.active .pixel-confirm-box {
        animation: pixelPop 240ms cubic-bezier(.2,.9,.2,1) forwards;
    }
    .pixel-confirm-title {
        font-family: 'Press Start 2P', monospace;
        font-size: 0.9rem;
        color: #8B4513;
        margin-bottom: 0.8rem;
        text-shadow: 1px 1px 0 #2F1B14;
    }
    .pixel-confirm-msg {
        font-size: 1rem;
        color: #2F1B14;
        margin-bottom: 1.2rem;
    }
    .pixel-confirm-actions {
        display: flex;
        flex-direction: column;
        gap: 0.8rem;
        justify-content: center;
        align-items: center;
        max-width: 300px;
        margin: 0 auto;
    }
    .pixel-confirm-btn {
        width: 100%;
        max-width: 280px;
        padding: 0.8rem 1rem;
        border: 4px solid #2F1B14;
        background: linear-gradient(45deg,#A0522D,#8B4513);
        color: #FAF0E6;
        font-family: 'Press Start 2P', monospace;
        cursor: pointer;
        box-shadow: 4px 4px 0px rgba(93,64,55,0.9);
        text-transform: uppercase;
        font-size: 0.65rem;
        letter-spacing: 1px;
        transition: all 0.15s ease;
        user-select: none;
        text-align: center;
    }
    .pixel-confirm-btn:hover {
        transform: translate(2px, 2px);
        box-shadow: 2px 2px 0px rgba(93,64,55,0.9);
        filter: brightness(1.05);
    }
    .pixel-confirm-btn:active {
        transform: translate(4px, 4px);
        box-shadow: none;
    }
    .pixel-confirm-btn.secondary {
        background: linear-gradient(45deg,#ccc7b3,#eee6d8);
        color: #2F1B14;
    }
    .pixel-confirm-btn.secondary:hover {
        transform: translate(2px, 2px);
        box-shadow: 2px 2px 0px rgba(47,27,20,0.9);
        filter: brightness(1.02);
    }
    `;

    const style = document.createElement('style');
    style.setAttribute('data-generated', 'pixel-signout-style');
    style.appendChild(document.createTextNode(css));
    document.head.appendChild(style);

    const overlay = document.createElement('div');
    overlay.className = 'pixel-confirm-overlay';
    overlay.style.display = 'none';
    overlay.id = 'pixelSignOutOverlay';

    overlay.innerHTML = `
        <div class="pixel-confirm-box">
            <div class="pixel-confirm-title">OPÇÕES DA CONTA</div>
            <div class="pixel-confirm-msg" id="pixelConfirmMsg">O que deseja fazer?</div>
            <div class="pixel-confirm-actions">
                <button class="pixel-confirm-btn pixel-confirm-change-account" id="pixelConfirmChangeAccount">ALTERAR NOME/SENHA</button>
                <button class="pixel-confirm-btn pixel-confirm-logout" id="pixelConfirmLogout">TERMINAR SESSÃO</button>
                <button class="pixel-confirm-btn secondary" id="pixelConfirmCancel">VOLTAR ATRÁS</button>
            </div>
        </div>
    `;

    document.body.appendChild(overlay);

    // Handlers
    const btnCancel = document.getElementById('pixelConfirmCancel');
    const btnLogout = document.getElementById('pixelConfirmLogout');
    const btnChangeUsername = document.getElementById('pixelConfirmChangeAccount');
    btnCancel.addEventListener('click', () => {
        hideSignOutModal();
    });

    btnChangeUsername.addEventListener('click', () => {
        const slot = overlay.getAttribute('data-slot');
        hideSignOutModal();
        showChangeAccountModal(slot);
    });

    btnLogout.addEventListener('click', async () => {
        const slot = overlay.getAttribute('data-slot');
        hideSignOutModal();
        try {
            if (slot) {
                await signOutPlayer(slot);
                if (!playerState.player1.profile && !playerState.player2.profile) {
                    activeScoringPlayer = PLAYER_SLOTS[0];
                } else if (activeScoringPlayer === slot) {
                    const other = PLAYER_SLOTS.find(s => s !== slot && playerState[s].profile);
                    if (other) activeScoringPlayer = other;
                }
                updateAuthUI();
                await loadLeaderboard();
            }
        } catch (err) {
            console.error('Erro ao terminar sessão via modal:', err);
        }
    });
}

function showSignOutConfirm(slot) {
    createSignOutModal();
    const overlay = document.getElementById('pixelSignOutOverlay');
    if (!overlay) return;
    const displayName = playerState[slot].profile?.username || PLAYER_LABELS[slot] || slot;
    const msgEl = document.getElementById('pixelConfirmMsg');
    if (msgEl) msgEl.textContent = `Logado como ${displayName}`;
    overlay.setAttribute('data-slot', slot);
    overlay.style.display = 'flex';
    // trigger active state for animation
    requestAnimationFrame(() => overlay.classList.add('active'));
}

function hideSignOutModal() {
    const overlay = document.getElementById('pixelSignOutOverlay');
    if (!overlay) return;
    overlay.classList.remove('active');
    // wait for fade-out transition then hide
    const onTransitionEnd = (e) => {
        if (e.target !== overlay) return;
        overlay.style.display = 'none';
        overlay.removeEventListener('transitionend', onTransitionEnd);
    };
    overlay.addEventListener('transitionend', onTransitionEnd);
}

// --- Pixel-styled change username modal ---
let _changeUsernameModalInitialized = false;
function createChangeUsernameModal() {
    if (_changeUsernameModalInitialized) return;
    _changeUsernameModalInitialized = true;

    // Add additional CSS for the change username modal
    const css = `
    .pixel-change-username-overlay {
        position: fixed;
        left: 0; top: 0; right: 0; bottom: 0;
        background: rgba(47,27,20,0.85);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 20001;
        image-rendering: pixelated;
        opacity: 0;
        transition: opacity 220ms ease;
        pointer-events: none;
    }
    .pixel-change-username-overlay.active {
        opacity: 1;
        pointer-events: auto;
    }
    .pixel-change-username-box {
        width: 480px;
        max-width: 95%;
        background: linear-gradient(45deg, var(--off-white, #FAF0E6), var(--cream, #F5F5DC));
        border: 6px solid #2F1B14;
        padding: 1.5rem;
        text-align: center;
        box-shadow: 8px 8px 0px rgba(93,64,55,0.9), 12px 12px 0px rgba(101,67,33,0.9);
        font-family: 'VT323', monospace;
        transform-origin: center center;
        transform: scale(0.96) translateY(-6px);
        opacity: 0;
    }

    .pixel-change-username-overlay.active .pixel-change-username-box {
        animation: pixelPop 240ms cubic-bezier(.2,.9,.2,1) forwards;
    }
    .pixel-change-username-title {
        font-family: 'Press Start 2P', monospace;
        font-size: 0.8rem;
        color: #8B4513;
        margin-bottom: 1rem;
        text-shadow: 1px 1px 0 #2F1B14;
    }
    .pixel-change-username-form {
        display: flex;
        flex-direction: column;
        gap: 0.8rem;
        margin-bottom: 1rem;
    }
    .pixel-input-group {
        text-align: left;
    }
    .pixel-input-label {
        display: block;
        font-size: 0.9rem;
        color: #2F1B14;
        margin-bottom: 0.3rem;
        font-weight: bold;
    }
    .pixel-input {
        width: 100%;
        padding: 0.6rem;
        border: 3px solid #2F1B14;
        background: #FAF0E6;
        color: #2F1B14;
        font-family: 'VT323', monospace;
        font-size: 1rem;
        box-sizing: border-box;
    }
    .pixel-input:focus {
        outline: none;
        border-color: #8B4513;
        background: #FFFDD0;
    }
    .pixel-change-username-actions {
        display: flex;
        gap: 0.6rem;
        justify-content: center;
    }
    .pixel-change-username-btn {
        padding: 0.7rem 0.9rem;
        border: 4px solid #2F1B14;
        background: linear-gradient(45deg,#A0522D,#8B4513);
        color: #FAF0E6;
        font-family: 'Press Start 2P', monospace;
        cursor: pointer;
        box-shadow: 4px 4px 0px rgba(93,64,55,0.9);
        text-transform: uppercase;
        font-size: 0.7rem;
        letter-spacing: 1px;
        transition: all 0.15s ease;
        user-select: none;
    }
    .pixel-change-username-btn:hover {
        transform: translate(2px, 2px);
        box-shadow: 2px 2px 0px rgba(93,64,55,0.9);
        filter: brightness(1.05);
    }
    .pixel-change-username-btn:active {
        transform: translate(4px, 4px);
        box-shadow: none;
    }
    .pixel-change-username-btn.secondary {
        background: linear-gradient(45deg,#ccc7b3,#eee6d8);
        color: #2F1B14;
    }
    .pixel-change-username-btn.secondary:hover {
        transform: translate(2px, 2px);
        box-shadow: 2px 2px 0px rgba(47,27,20,0.9);
        filter: brightness(1.02);
    }
    .pixel-change-username-error {
        color: #8B0000;
        font-size: 0.8rem;
        margin-top: 0.5rem;
        text-align: center;
        min-height: 1rem;
    }
    `;

    const style = document.createElement('style');
    style.setAttribute('data-generated', 'pixel-change-username-style');
    style.appendChild(document.createTextNode(css));
    document.head.appendChild(style);

    const overlay = document.createElement('div');
    overlay.className = 'pixel-change-username-overlay';
    overlay.style.display = 'none';
    overlay.id = 'pixelChangeUsernameOverlay';

    overlay.innerHTML = `
        <div class="pixel-change-username-box">
            <div class="pixel-change-username-title">ALTERAR CONTA</div>
            <form class="pixel-change-username-form" id="changeAccountForm">
                <div class="pixel-input-group" id="currentPasswordGroup">
                    <label class="pixel-input-label" for="currentPassword">SENHA ATUAL:</label>
                    <input type="password" class="pixel-input" id="currentPassword" required>
                </div>

                <!-- Hidden until current password is verified -->
                <div id="changeFields" style="display:none;">
                    <div class="pixel-input-group">
                        <label class="pixel-input-label" for="newUsername">NOVO NOME (opcional):</label>
                        <input type="text" class="pixel-input" id="newUsername" maxlength="50" placeholder="Deixe vazio para manter">
                    </div>
                    <div class="pixel-input-group">
                        <label class="pixel-input-label" for="confirmNewUsername">CONFIRMAR NOVO NOME:</label>
                        <input type="text" class="pixel-input" id="confirmNewUsername" maxlength="50" placeholder="Deixe vazio se não alterar">
                    </div>
                    <div class="pixel-input-group">
                        <label class="pixel-input-label" for="newPassword">NOVA SENHA (opcional):</label>
                        <input type="password" class="pixel-input" id="newPassword" placeholder="Deixe vazio para manter">
                    </div>
                    <div class="pixel-input-group">
                        <label class="pixel-input-label" for="confirmNewPassword">CONFIRMAR NOVA SENHA:</label>
                        <input type="password" class="pixel-input" id="confirmNewPassword" placeholder="Deixe vazio se não alterar">
                    </div>
                </div>
            </form>
            <div class="pixel-change-username-error" id="changeAccountError"></div>
            <div class="pixel-change-username-actions">
                <!-- Initially show 'Verificar' button. After success, show 'Alterar' -->
                <button class="pixel-change-username-btn" id="pixelVerifyCurrentPassword">VERIFICAR</button>
                <button class="pixel-change-username-btn" id="pixelChangeAccountSubmit" style="display:none;">ALTERAR</button>
                <button class="pixel-change-username-btn secondary" id="pixelChangeAccountCancel">CANCELAR</button>
            </div>
        </div>
    `;

    document.body.appendChild(overlay);

    // Handlers
    const btnCancel = document.getElementById('pixelChangeAccountCancel');
    const btnSubmit = document.getElementById('pixelChangeAccountSubmit');
    const btnVerify = document.getElementById('pixelVerifyCurrentPassword');
    const form = document.getElementById('changeAccountForm');
    const changeFields = document.getElementById('changeFields');
    const errorEl = document.getElementById('changeAccountError');

    // initial state: only verification visible
    if (btnSubmit) btnSubmit.style.display = 'none';
    if (changeFields) changeFields.style.display = 'none';
    overlay.setAttribute('data-verified', 'false');

    btnCancel.addEventListener('click', () => {
        hideChangeUsernameModal();
    });

    form.addEventListener('submit', (e) => {
        e.preventDefault();
        handleChangeAccount();
    });

    btnSubmit.addEventListener('click', () => {
        handleChangeAccount();
    });

    // Verify current password before showing change fields
    btnVerify.addEventListener('click', async () => {
        const slot = overlay.getAttribute('data-slot');
        const currentPassword = document.getElementById('currentPassword').value.trim();
        if (!currentPassword) {
            errorEl.textContent = 'Digite a senha atual';
            return;
        }

        errorEl.textContent = 'Verificando...';
        try {
            // attempt sign in with the provided password to verify
            const session = playerState[slot]?.session;
            if (!session || !session.user || !session.user.email) {
                throw new Error('Sessão inválida');
            }
            const email = session.user.email;
            const { data, error: signInError } = await publicSupabase.auth.signInWithPassword({
                email: email,
                password: currentPassword,
            });

            if (signInError) {
                throw new Error('Senha atual incorreta');
            }

            // sign out temporary session created by verification
            await publicSupabase.auth.signOut();

            // reveal change fields
            overlay.setAttribute('data-verified', 'true');
            if (changeFields) changeFields.style.display = 'block';
            const currentGroup = document.getElementById('currentPasswordGroup');
            if (currentGroup) currentGroup.style.display = 'none';
            if (btnVerify) btnVerify.style.display = 'none';
            if (btnSubmit) btnSubmit.style.display = 'inline-block';
            errorEl.textContent = 'Senha verificada. Agora você pode alterar os campos.';
            setTimeout(() => {
                const el = document.getElementById('newUsername');
                if (el) el.focus();
            }, 120);
        } catch (err) {
            console.error('Erro ao verificar senha:', err);
            errorEl.textContent = err.message || 'Erro ao verificar senha';
        }
    });
}

function showChangeAccountModal(slot) {
    createChangeUsernameModal();
    const overlay = document.getElementById('pixelChangeUsernameOverlay');
    if (!overlay) return;
    
    // Clear form
    document.getElementById('currentPassword').value = '';
    document.getElementById('newUsername').value = '';
    document.getElementById('confirmNewUsername').value = '';
    document.getElementById('newPassword').value = '';
    document.getElementById('confirmNewPassword').value = '';
    document.getElementById('changeAccountError').textContent = '';
    
    // reset verification state and visibility
    overlay.setAttribute('data-slot', slot);
    overlay.setAttribute('data-verified', 'false');
    const changeFields = document.getElementById('changeFields');
    const btnVerify = document.getElementById('pixelVerifyCurrentPassword');
    const btnSubmit = document.getElementById('pixelChangeAccountSubmit');
    const currentGroup = document.getElementById('currentPasswordGroup');
    if (changeFields) changeFields.style.display = 'none';
    if (btnVerify) btnVerify.style.display = 'inline-block';
    if (btnSubmit) btnSubmit.style.display = 'none';
    if (currentGroup) currentGroup.style.display = 'block';
    overlay.style.display = 'flex';
    // trigger active state for animation
    requestAnimationFrame(() => overlay.classList.add('active'));
    
    // Focus on password field
    setTimeout(() => document.getElementById('currentPassword').focus(), 300);
}

function hideChangeUsernameModal() {
    const overlay = document.getElementById('pixelChangeUsernameOverlay');
    if (!overlay) return;
    overlay.classList.remove('active');
    // wait for fade-out transition then hide
    const onTransitionEnd = (e) => {
        if (e.target !== overlay) return;
        overlay.style.display = 'none';
        overlay.removeEventListener('transitionend', onTransitionEnd);
    };
    overlay.addEventListener('transitionend', onTransitionEnd);
}

async function handleChangeAccount() {
    const slot = document.getElementById('pixelChangeUsernameOverlay').getAttribute('data-slot');
    const currentPassword = document.getElementById('currentPassword').value.trim();
    const newUsername = document.getElementById('newUsername').value.trim();
    const confirmNewUsername = document.getElementById('confirmNewUsername').value.trim();
    const newPassword = document.getElementById('newPassword').value.trim();
    const confirmNewPassword = document.getElementById('confirmNewPassword').value.trim();
    const errorEl = document.getElementById('changeAccountError');

    // Require prior verification step
    const overlayEl = document.getElementById('pixelChangeUsernameOverlay');
    if (!overlayEl || overlayEl.getAttribute('data-verified') !== 'true') {
        errorEl.textContent = 'Verifique a senha atual antes de alterar os dados';
        return;
    }

    // Validation
    if (!currentPassword) {
        errorEl.textContent = 'Digite a senha atual';
        return;
    }

    // Check if user wants to change username
    const wantsToChangeUsername = newUsername.length > 0;
    const wantsToChangePassword = newPassword.length > 0;

    if (!wantsToChangeUsername && !wantsToChangePassword) {
        errorEl.textContent = 'Preencha pelo menos um campo para alterar';
        return;
    }

    if (wantsToChangeUsername) {
        if (newUsername !== confirmNewUsername) {
            errorEl.textContent = 'Os nomes não coincidem';
            return;
        }
        if (newUsername.length < 3) {
            errorEl.textContent = 'Nome deve ter pelo menos 3 caracteres';
            return;
        }
        if (newUsername.length > 50) {
            errorEl.textContent = 'Nome deve ter no máximo 50 caracteres';
            return;
        }
    }

    if (wantsToChangePassword) {
        if (newPassword !== confirmNewPassword) {
            errorEl.textContent = 'As senhas não coincidem';
            return;
        }
        if (newPassword.length < 6) {
            errorEl.textContent = 'Senha deve ter pelo menos 6 caracteres';
            return;
        }
    }

    errorEl.textContent = 'Verificando...';

    try {
        const success = await updatePlayerAccount(slot, currentPassword, 
            wantsToChangeUsername ? newUsername : null,
            wantsToChangePassword ? newPassword : null);
        if (success) {
            hideChangeUsernameModal();
            updateAuthUI();
            await loadLeaderboard();
            alert('Conta alterada com sucesso!');
        }
    } catch (error) {
        console.error('Erro ao alterar conta:', error);
        errorEl.textContent = error.message || 'Erro ao alterar conta';
    }
}

async function updatePlayerAccount(slot, currentPassword, newUsername, newPassword) {
    const client = getPlayerClient(slot);
    const session = playerState[slot].session;
    const profile = playerState[slot].profile;

    if (!session || !profile) {
        throw new Error('Sessão inválida');
    }

    const email = session.user.email;

    // First, verify the current password by attempting to sign in
    let tempSession = null;
    try {
        const { data, error: signInError } = await publicSupabase.auth.signInWithPassword({
            email: email,
            password: currentPassword,
        });

        if (signInError) {
            throw new Error('Senha atual incorreta');
        }

        tempSession = data.session;
    } catch (error) {
        if (error.message === 'Senha atual incorreta') {
            throw error;
        }
        throw new Error('Erro ao verificar senha');
    }

    // Update username if provided
    if (newUsername) {
        try {
            const { data: existingUser, error: checkError } = await client
                .from('profiles')
                .select('id')
                .eq('username', newUsername)
                .neq('id', profile.id)
                .single();

            if (checkError && checkError.code !== 'PGRST116') {
                throw new Error('Erro ao verificar disponibilidade do nome');
            }

            if (existingUser) {
                throw new Error('Este nome já está em uso');
            }
        } catch (error) {
            if (error.message.includes('já está em uso') || error.message.includes('verificar disponibilidade')) {
                throw error;
            }
            throw new Error('Erro ao verificar nome');
        }

        try {
            const { error: updateError } = await client
                .from('profiles')
                .update({ username: newUsername })
                .eq('id', profile.id);

            if (updateError) {
                throw new Error('Erro ao atualizar nome');
            }

            // Update local profile
            playerState[slot].profile.username = newUsername;
        } catch (error) {
            throw new Error('Erro ao salvar novo nome');
        }
    }

    // Update password if provided
    if (newPassword) {
        try {
            const { error: updatePasswordError } = await publicSupabase.auth.updateUser({
                password: newPassword
            });

            if (updatePasswordError) {
                throw new Error('Erro ao atualizar senha');
            }
        } catch (error) {
            throw new Error('Erro ao salvar nova senha');
        } finally {
            // Sign out from the temporary session
            await publicSupabase.auth.signOut();
        }
    }

    return true;
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAuth);
} else {
    initAuth();
}

// Expose handlers globally for inline attributes
window.handleLogin = handleLogin;
window.handleRegister = handleRegister;
window.closeAuthModal = closeAuthModal;
window.showLoginForm = showLoginForm;
window.showRegisterForm = showRegisterForm;
window.openAuthModal = openAuthModal;
window.handleLogoutAll = handleLogoutAll;
window.openAdminPanel = openAdminPanel;
window.closeAdminPanel = closeAdminPanel;
// Expose helper checks so the Godot Web build can query auth state
window.playersAuthenticatedCount = playersAuthenticatedCount;
window.areBothPlayersAuthenticated = function() { return playersAuthenticatedCount() === 2; };

// Intercept clicks on the Godot canvas to require authentication before allowing interaction
function _installCanvasAuthGuard() {
    try {
        const canvas = document.getElementById('canvas');
        if (!canvas) return;

        // Create/show an explanatory overlay the first time the user interacts without auth
        let overlay = null;

        function createOverlay() {
            // If overlay already exists in DOM, return it
            const existing = document.getElementById('auth-explain-overlay');
            if (existing) return existing;

            // Inject overlay-specific CSS to guarantee exact button hover/active behaviour
            if (!document.getElementById('auth-explain-style')) {
                const s = document.createElement('style');
                s.id = 'auth-explain-style';
                s.appendChild(document.createTextNode(`
                    #auth-explain-overlay .pixel-change-username-btn {
                        transition: all 0.15s ease !important;
                        box-shadow: 4px 4px 0px rgba(93,64,55,0.9) !important;
                        transform: translate(0,0) !important;
                        filter: none !important;
                        opacity: 1 !important;
                        backface-visibility: hidden;
                        -webkit-font-smoothing: antialiased;
                    }
                    #auth-explain-overlay .pixel-change-username-btn:hover {
                        transform: translate(2px, 2px) !important;
                        box-shadow: 2px 2px 0px rgba(93,64,55,0.9) !important;
                        filter: none !important;
                    }
                    #auth-explain-overlay .pixel-change-username-btn:active {
                        transform: translate(4px, 4px) !important;
                        box-shadow: none !important;
                    }
                    #auth-explain-overlay .pixel-change-username-btn.secondary:hover {
                        box-shadow: 2px 2px 0px rgba(47,27,20,0.9) !important;
                    }
                `));
                document.head.appendChild(s);
            }

            const o = document.createElement('div');
            o.id = 'auth-explain-overlay';
            Object.assign(o.style, {
                position: 'fixed',
                left: '0',
                top: '0',
                width: '100%',
                height: '100%',
                background: 'rgba(0,0,0,0.55)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: '99999',
                pointerEvents: 'auto',
                flexDirection: 'column',
                gap: '16px',
                padding: '20px',
                boxSizing: 'border-box'
            });

            const card = document.createElement('div');
            Object.assign(card.style, {
                background: '#FFF7E0',
                color: '#2b1a10',
                padding: '20px',
                borderRadius: '2px',
                maxWidth: '560px',
                textAlign: 'left',
                boxShadow: '10px 8px 0 rgba(0,0,0,0.45)',
                border: '6px solid #3e2414',
                fontFamily: "'VT323', monospace",
                lineHeight: '1.2'
            });


            const title = document.createElement('div');
            title.textContent = 'INICIAR SESSÃO OBRIGATÓRIA';
            Object.assign(title.style, { fontSize: '22px', fontWeight: '700', marginBottom: '10px', textAlign: 'center' });

            const msg = document.createElement('div');
            // Texto sem pontos/bullets — apenas informação
            msg.innerHTML = '<strong>Porque não podes jogar ainda</strong><br>É obrigatório que ambos os jogadores iniciem sessão antes de jogar. Sem sessão não conseguimos guardar pontuações nem identificar jogadores. Por favor inicia sessão em ambos os slots para continuar.';
            Object.assign(msg.style, { fontSize: '14px', marginBottom: '16px', lineHeight: '1.45', textAlign: 'left' });

            const actions = document.createElement('div');
            Object.assign(actions.style, { display: 'flex', gap: '14px', justifyContent: 'flex-end', marginTop: '6px' });

            const loginBtn = document.createElement('button');
            loginBtn.textContent = 'VERIFICAR';
            Object.assign(loginBtn.style, {
                padding: '10px 18px',
                cursor: 'pointer',
                borderRadius: '2px',
                border: '4px solid #3e2414',
                background: 'linear-gradient(#b66a3a, #8e4422)',
                color: '#fff',
                fontWeight: '700',
                fontFamily: "'Press Start 2P', monospace",
                letterSpacing: '1px',
                textTransform: 'uppercase',
                boxShadow: '6px 6px 0 #2b1a10',
                transform: 'translate(0,0)',
                display: 'inline-block',
                minWidth: '120px',
                textAlign: 'center'
            });

            const closeBtn = document.createElement('button');
            closeBtn.textContent = 'CANCELAR';
            Object.assign(closeBtn.style, {
                padding: '10px 18px',
                cursor: 'pointer',
                borderRadius: '2px',
                border: '4px solid #3e2414',
                background: 'linear-gradient(#f0e6d4, #e0d4bf)',
                color: '#2b1a10',
                fontWeight: '700',
                fontFamily: "'Press Start 2P', monospace",
                letterSpacing: '1px',
                textTransform: 'uppercase',
                boxShadow: '6px 6px 0 #2b1a10',
                transform: 'translate(0,0)',
                display: 'inline-block',
                minWidth: '120px',
                textAlign: 'center'
            });

            // Use the exact button styles used in the account modal so appearance and animations match
            loginBtn.className = 'pixel-change-username-btn';
            closeBtn.className = 'pixel-change-username-btn secondary';

            // Minimal inline tweaks just to ensure spacing — visual style (hover/active) comes from CSS
            loginBtn.style.minWidth = '110px';
            closeBtn.style.minWidth = '110px';

            actions.appendChild(loginBtn);
            actions.appendChild(closeBtn);

            card.appendChild(title);
            card.appendChild(msg);
            card.appendChild(actions);
            o.appendChild(card);

            // Button actions
            loginBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                // Open modal if available
                if (typeof window.openAuthModal === 'function') {
                    window.openAuthModal();
                }
                hideOverlay();
            });

            closeBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                hideOverlay();
            });

            // Clicking outside the card also closes
            o.addEventListener('click', (ev) => {
                if (ev.target === o) hideOverlay();
            });

            document.body.appendChild(o);
            return o;
        }

        function showOverlay() {
            if (!overlay) overlay = createOverlay();
            overlay.style.display = 'flex';
        }

        function hideOverlay() {
            if (overlay) overlay.style.display = 'none';
        }

        // Use pointerdown and capture phase to stop events before Godot receives them
        const guard = (ev) => {
            try {
                if (typeof window.areBothPlayersAuthenticated === 'function' && window.areBothPlayersAuthenticated()) {
                    return; // both players authenticated — allow event
                }
                // Not authenticated: prevent game interaction and show explanation overlay
                ev.preventDefault();
                ev.stopImmediatePropagation();
                ev.stopPropagation();
                showOverlay();
            } catch (e) {
                console.error('Canvas auth guard error:', e);
            }
        };

        // Remove existing to avoid duplicates
        canvas.removeEventListener('pointerdown', guard, true);
        canvas.addEventListener('pointerdown', guard, true);

        // Also guard touchstart and mousedown for broader coverage
        canvas.removeEventListener('touchstart', guard, true);
        canvas.addEventListener('touchstart', guard, true);
        canvas.removeEventListener('mousedown', guard, true);
        canvas.addEventListener('mousedown', guard, true);
    } catch (e) {
        console.warn('Could not install canvas auth guard:', e);
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', _installCanvasAuthGuard);
} else {
    _installCanvasAuthGuard();
}

// Função de RESET DE EMERGÊNCIA - Use no console: emergencyReset()
window.emergencyReset = async function() {
    console.log('🚨 INICIANDO RESET DE EMERGÊNCIA...');
    
    // 1. Fecha qualquer modal aberto
    closeAuthModal();
    if (adminState.isPanelOpen) {
        closeAdminPanel();
    }
    
    // 2. Limpa todo o localStorage
    try {
        localStorage.clear();
        console.log('✅ localStorage limpo');
    } catch (e) {
        console.error('❌ Erro ao limpar localStorage:', e);
    }
    
    // 3. Faz logout de todos os slots
    for (const slot of PLAYER_SLOTS) {
        try {
            const client = getPlayerClient(slot);
            await client.auth.signOut();
            playerState[slot].session = null;
            playerState[slot].profile = null;
            playerState[slot].isAdmin = false;
            await untrackPlayerPresence(slot);
            console.log(`✅ ${slot} deslogado`);
        } catch (e) {
            console.error(`❌ Erro ao deslogar ${slot}:`, e);
        }
    }
    
    // 4. Reset do estado do admin
    adminState.slot = null;
    adminState.initialized = false;
    adminState.users.clear();
    adminState.onlineUsers = [];
    adminState.isPanelOpen = false;
    adminState.refreshInProgress = false;
    console.log('✅ Estado do admin resetado');
    
    // 5. Reset das variáveis globais
    activePlayerSlot = null;
    activeAuthMode = 'login';
    activeScoringPlayer = 'player1';
    console.log('✅ Variáveis globais resetadas');
    
    // 6. Atualiza a UI
    updateAuthUI();
    console.log('✅ UI atualizada');
    
    console.log('✅ RESET COMPLETO! Recarregue a página (F5)');
    alert('✅ Reset completo! Clique em OK e depois recarregue a página (F5)');
};

console.log('💡 Se tiver problemas, digite no console: emergencyReset()');
