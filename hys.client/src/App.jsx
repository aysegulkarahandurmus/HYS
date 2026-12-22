import { useEffect, useRef, useState } from 'react';
import WarehousesPage from './pages/WarehousesPage';
import ItemsPage from './pages/ItemsPage';
import ItemMovementsPage from './pages/ItemMovementsPage';
import WarehouseTransfersPage from './pages/WarehouseTransfersPage';
import FavoritesPage from './pages/FavoritesPage';
import DataImportPage from './pages/DataImportPage';
import UserGuidePage from './pages/UserGuidePage';
import ExternalConnectionsPage from './pages/ExternalConnectionsPage';
import FixedAssetsPage from './pages/FixedAssetsPage';
import AssetCustodiesPage from './pages/AssetCustodiesPage';
import SalesContractsPage from './pages/SalesContractsPage';
import ProgressBillingsPage from './pages/ProgressBillingsPage';
import AIAssistantPage from './pages/AIAssistantPage';
import ScreenFrame from './components/ScreenFrame';
import AuthPage from './pages/AuthPage';
import UserAdminPage from './pages/UserAdminPage';
import PermissionCatalogPage from './pages/PermissionCatalogPage';
import AccountSecurityPage from './pages/AccountSecurityPage';
import AppearanceSettingsPage from './pages/AppearanceSettingsPage';
import AuditLogsPage from './pages/AuditLogsPage';
import WorkOrderDefinitionsPage from './pages/WorkOrderDefinitionsPage';
import { apiFetch, clearAccessToken, getAccessToken } from './apiClient';
import { setCurrentPermissions } from './auth/permissionAccess';

const SHORTCUTS_URL = 'https://localhost:7027/api/shortcuts';
const STARTUP_URL = 'https://localhost:7027/api/userpreferences/startup-page';
const FAVORITES_URL = 'https://localhost:7027/api/userpreferences/favorites';
const APPEARANCE_URL = 'https://localhost:7027/api/userpreferences/appearance';
const DEFAULT_APPEARANCE = { colorScheme: 'blue', theme: 'light', accentColor: '#2563EB', density: 'comfortable' };

const DEFAULT_SHORTCUT_MAP = {
    NEW_RECORD: 'Ctrl+A',
    EDIT_RECORD: 'Ctrl+D',
    SAVE_RECORD: 'Ctrl+S',
    CLOSE_MODAL: 'Escape',
};

const WORK_ORDER_DEFINITION_SCREENS = [
    { id: 'work-order-statuses', kind: 'status', label: 'İş Emri Durumları' },
    { id: 'work-order-priorities', kind: 'priority', label: 'İş Emri Öncelikleri' },
    { id: 'work-order-types', kind: 'type', label: 'İş Emri Türleri' },
    { id: 'work-order-work-types', kind: 'work-type', label: 'İş Tipleri' },
    { id: 'work-order-waiting-reasons', kind: 'waiting-reason', label: 'Bekleme Nedenleri' },
];

const READY_SCREENS = [
    { id: 'items', label: 'Malzeme Kartları' },
    { id: 'stock-movements', label: 'Stok Hareketleri' },
    { id: 'warehouse-transfer', label: 'Depo Transfer' },
    { id: 'warehouses', label: 'Depo Tanımları' },
    { id: 'excel-import', label: 'Excel / Toplu Veri Aktarımı' },
    { id: 'integration-params', label: 'ERP / API Bağlantı Tanımları' },
    { id: 'asset-cards', label: 'Demirbaş Tanımları' },
    { id: 'custody', label: 'Zimmet İşlemleri' },
    { id: 'contracts', label: 'Sözleşme & Birim Fiyat Tanımları' },
    { id: 'progress-billing', label: 'Hakediş & Satış İşlemleri' },
    ...WORK_ORDER_DEFINITION_SCREENS.map(({ id, label }) => ({ id, label })),
    { id: 'user-admin', label: 'Kullanıcı ve Yetki Yönetimi' },
    { id: 'permission-catalog', label: 'Yetki Kataloğu' },
    { id: 'account-security', label: 'Hesap Güvenliği' },
    { id: 'appearance-settings', label: 'Görünüm ve Kişiselleştirme' },
    { id: 'audit-logs', label: 'İşlem Geçmişi' },
];

const eventToCombo = (e) => {
    const ignoredKeys = ['Control', 'Shift', 'Alt', 'Meta'];
    if (ignoredKeys.includes(e.key)) return null;

    const parts = [];
    if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
    if (e.altKey) parts.push('Alt');
    if (e.shiftKey) parts.push('Shift');

    let keyName = e.key;
    if (keyName === ' ') keyName = 'Space';
    else if (keyName.length === 1) keyName = keyName.toUpperCase();

    parts.push(keyName);
    return parts.join('+');
};

const MENU_TREE = [
    {
        key: 'help',
        label: 'Kullanım Kılavuzu',
        icon: '❔',
        directScreenId: 'help',
    },
    {
        key: 'favoriler',
        label: 'Sık Kullanılanlar',
        icon: '⭐',
        directScreenId: 'favorites',
    },
    {
        key: 'malzeme',
        label: 'Malzeme Yönetimi',
        icon: '📦',
        children: [
            { id: 'items', label: 'Malzeme Kartları', icon: '📋', ready: true },
            { id: 'stock-movements', label: 'Stok Hareketleri', icon: '🔄', ready: true },
            { id: 'warehouse-transfer', label: 'Depo Transfer', icon: '🚚', ready: true },
            {
                key: 'malzeme-tanimlar',
                label: 'Tanımlar',
                icon: '📁',
                screens: [
                    { id: 'warehouses', label: 'Depo Tanımları', ready: true },
                ],
            },
        ],
    },
    {
        key: 'demirbas',
        label: 'Demirbaş & Zimmet',
        icon: '🏷',
        children: [
            { id: 'custody', label: 'Zimmet İşlemleri', icon: '🔄', ready: true, phase: 'Faz 3' },
            {
                key: 'demirbas-tanimlar',
                label: 'Tanımlar',
                icon: '📁',
                screens: [
                    { id: 'asset-cards', label: 'Demirbaş Tanımları', ready: true, phase: 'Faz 3' },
                ],
            },
        ],
    },
    {
        key: 'maintenance',
        label: 'Bakım Yönetimi',
        icon: '🛠',
        children: [
            {
                key: 'work-order-definitions',
                label: 'Tanımlar',
                icon: '📁',
                screens: WORK_ORDER_DEFINITION_SCREENS.map(({ id, label }) => ({ id, label, ready: true })),
            },
        ],
    },
    {
        key: 'satis',
        label: 'Satış & Hakediş',
        icon: '📑',
        children: [
            { id: 'progress-billing', label: 'Hakediş & Satış İşlemleri', icon: '🔄', ready: true, phase: 'Faz 4' },
            {
                key: 'satis-tanimlar',
                label: 'Tanımlar',
                icon: '📁',
                screens: [
                    { id: 'contracts', label: 'Sözleşme & Birim Fiyat Tanımları', ready: true, phase: 'Faz 4' },
                ],
            },
        ],
    },
    {
        key: 'aktarim-ai',
        label: 'Aktarım & Yapay Zeka',
        icon: '🤖',
        children: [
            { id: 'excel-import', label: 'Excel / Toplu Veri Aktarımı', icon: '📊', ready: true, phase: 'Faz 2' },
            { id: 'ai-assistant', label: 'Yapay Zeka Asistanı', icon: '✨', ready: true, phase: 'Faz 5 tasarım' },
            {
                key: 'aktarim-tanimlar',
                label: 'Tanımlar',
                icon: '📁',
                screens: [
                    { id: 'integration-params', label: 'ERP / API Bağlantı Tanımları', ready: true, phase: 'Faz 2B' },
                ],
            },
        ],
    },
    {
        key: 'sistem',
        label: 'Sistem',
        icon: '⚙',
        children: [
            { id: 'audit-logs', label: 'İşlem Geçmişi', icon: '🧾', ready: true },
            {
                key: 'sistem-tanimlar',
                label: 'Tanımlar',
                icon: '📁',
                screens: [
                    { id: 'shortcuts', label: '⌨ Kısayol Ayarları', ready: true },
                    { id: 'startup-setting', label: '🚀 Açılış Sayfası Ayarı', ready: true },
                    { id: 'user-admin', label: '👥 Kullanıcı ve Yetki Yönetimi', ready: true },
                    { id: 'permission-catalog', label: 'Yetki Kataloğu', ready: true },
                    { id: 'account-security', label: '🔐 Hesap Güvenliği', ready: true },
                    { id: 'appearance-settings', label: '🎨 Görünüm ve Kişiselleştirme', ready: true },
                ],
            },
        ],
    },
];

function App() {
    const [authStatus, setAuthStatus] = useState({ state: 'checking', user: null });
    const [appearance, setAppearance] = useState(DEFAULT_APPEARANCE);
    const [activePage, setActivePage] = useState(null);
    const [startupPage, setStartupPage] = useState('');
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const [isAiPanelOpen, setIsAiPanelOpen] = useState(true);

    const [expandedGroups, setExpandedGroups] = useState({ malzeme: true });
    const [expandedSubGroups, setExpandedSubGroups] = useState({ 'malzeme-tanimlar': true });

    const [shortcuts, setShortcuts] = useState([]);
    const [draftShortcuts, setDraftShortcuts] = useState([]);
    const [isShortcutModalOpen, setIsShortcutModalOpen] = useState(false);
    const [capturingKey, setCapturingKey] = useState(null);
    const [shortcutError, setShortcutError] = useState('');

    const [isStartupModalOpen, setIsStartupModalOpen] = useState(false);
    const [draftStartupPage, setDraftStartupPage] = useState('');

    const [favorites, setFavorites] = useState([]);
    const [isCapturingFavoriteKey, setIsCapturingFavoriteKey] = useState(false);
    const [pendingEditTarget, setPendingEditTarget] = useState(null);

    const handleOpenMovement = (mov) => {
        if (!mov) return;
        if (String(mov.documentNo || '').startsWith('TRF-')) {
            setPendingEditTarget({ page: 'warehouse-transfer', documentNo: mov.documentNo });
            setActivePage('warehouse-transfer');
        } else {
            setPendingEditTarget({ page: 'stock-movements', movementId: mov.id });
            setActivePage('stock-movements');
        }
    };
    const retryTimerRef = useRef(null);

    const hasPermission = (code) => authStatus.user?.permissions?.includes(code) === true;
    const screenPermissions = {
        items: 'items.menu', 'stock-movements': 'stock-movements.menu', 'warehouse-transfer': 'warehouse-transfers.menu',
        warehouses: 'warehouses.menu', 'asset-cards': 'fixed-assets.menu', custody: 'asset-custodies.menu', contracts: 'contracts.menu',
        'progress-billing': 'progress-billings.menu', 'user-admin': 'users.manage', 'permission-catalog': 'users.manage',
        'excel-import': 'data-import.read', 'integration-params': 'integrations.menu',
        'audit-logs': 'audit-logs.read',
    };
    const canOpenScreen = (screenId) => {
        if (['home', 'help', 'favorites', 'ai-assistant', 'account-security', 'appearance-settings'].includes(screenId)) return true;
        if (['shortcuts', 'startup-setting'].includes(screenId)) return hasPermission('settings.read');
        if (WORK_ORDER_DEFINITION_SCREENS.some((screen) => screen.id === screenId)) return hasPermission('work-orders.menu');
        const permission = screenPermissions[screenId];
        return permission ? hasPermission(permission) : false;
    };

    useEffect(() => {
        let cancelled = false;
        const initializeAuth = async () => {
            try {
                const statusResponse = await apiFetch('https://localhost:7027/api/auth/status');
                const status = await statusResponse.json();
                if (!statusResponse.ok) throw new Error('HYS API oturum durumu alınamadı.');
                if (status.requiresInitialSetup) {
                    clearAccessToken();
                    setCurrentPermissions([]);
                    if (!cancelled) setAuthStatus({ state: 'setup', user: null });
                    return;
                }
                if (!getAccessToken()) {
                    setCurrentPermissions([]);
                    if (!cancelled) setAuthStatus({ state: 'login', user: null });
                    return;
                }
                const meResponse = await apiFetch('https://localhost:7027/api/auth/me');
                if (!meResponse.ok) throw new Error('Oturum doğrulanamadı.');
                const user = await meResponse.json();
                setCurrentPermissions(user.permissions);
                if (!cancelled) setAuthStatus({ state: 'authenticated', user });
            } catch {
                setCurrentPermissions([]);
                if (!cancelled) setAuthStatus({ state: 'error', user: null });
            }
        };
        const onSessionExpired = () => { setCurrentPermissions([]); setAuthStatus({ state: 'login', user: null }); };
        window.addEventListener('hys:session-expired', onSessionExpired);
        initializeAuth();
        return () => { cancelled = true; window.removeEventListener('hys:session-expired', onSessionExpired); };
    }, []);

    const shortcutMap = { ...DEFAULT_SHORTCUT_MAP };
    shortcuts.forEach((s) => {
        shortcutMap[s.actionKey] = s.keyCombo;
    });

    const fetchInitialPreferences = async (retryAttempt = 0) => {
        if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
        try {
            const appearanceResponse = await apiFetch(APPEARANCE_URL);
            if (appearanceResponse.ok) setAppearance({ ...DEFAULT_APPEARANCE, ...(await appearanceResponse.json()) });
        } catch {
            // Keep the default appearance if personal preferences are temporarily unavailable.
        }
        if (!hasPermission('settings.read')) {
            setActivePage('home');
            return;
        }

        try {
            const [scRes, stRes, favRes] = await Promise.all([
                apiFetch(SHORTCUTS_URL),
                apiFetch(STARTUP_URL),
                apiFetch(FAVORITES_URL),
            ]);
            if (!scRes.ok || !stRes.ok || !favRes.ok) throw new Error('Ayarlar alınamadı.');

            const [scData, stData, favData] = await Promise.all([
                scRes.json(),
                stRes.json(),
                favRes.json(),
            ]);

            setShortcuts(scData);
            setStartupPage(stData.startupPage || '');
            setFavorites(favData);
            setActivePage(stData.startupPage && canOpenScreen(stData.startupPage) ? stData.startupPage : 'home');
        } catch {
            if (retryAttempt < 4) {
                retryTimerRef.current = setTimeout(() => fetchInitialPreferences(retryAttempt + 1), 1500);
            } else {
                setActivePage('home');
            }
        }
    };

    useEffect(() => {
        if (authStatus.state !== 'authenticated') return undefined;
        fetchInitialPreferences();
        return () => {
            if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
        };
    }, [authStatus.state]);

    useEffect(() => {
        const applyAppearance = () => {
            const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches === true;
            const isDark = appearance.theme === 'dark' || (appearance.theme === 'system' && prefersDark);
            document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
            document.documentElement.dataset.density = appearance.density || 'comfortable';
            document.documentElement.style.setProperty('--hys-accent', appearance.accentColor || DEFAULT_APPEARANCE.accentColor);
        };
        applyAppearance();
        if (appearance.theme !== 'system') return undefined;
        const media = window.matchMedia('(prefers-color-scheme: dark)');
        media.addEventListener('change', applyAppearance);
        return () => media.removeEventListener('change', applyAppearance);
    }, [appearance]);

    useEffect(() => {
        const handleKeyDown = (e) => {
            if (isShortcutModalOpen) {
                const pressedCombo = eventToCombo(e);
                if (!pressedCombo) return;

                if (capturingKey) {
                    e.preventDefault();
                    e.stopPropagation();
                    setDraftShortcuts((prev) =>
                        prev.map((item) =>
                            item.actionKey === capturingKey ? { ...item, keyCombo: pressedCombo } : item
                        )
                    );
                    setCapturingKey(null);
                    setShortcutError('');
                    return;
                }

                if (e.key === 'Escape') setIsShortcutModalOpen(false);
                return;
            }

            if (isStartupModalOpen) {
                if (e.key === 'Escape') setIsStartupModalOpen(false);
                return;
            }

            if (isMenuOpen && e.key === 'Escape') {
                setIsMenuOpen(false);
                return;
            }

            if (!isCapturingFavoriteKey) {
                const tag = e.target?.tagName?.toUpperCase();
                const isTypingInInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
                if (!isTypingInInput) {
                    const pressed = eventToCombo(e);
                    if (pressed) {
                        const matchedFav = favorites.find(
                            (f) => f.shortcutKey && f.shortcutKey.trim().toLowerCase() === pressed.toLowerCase()
                        );
                        if (matchedFav) {
                            e.preventDefault();
                            setIsMenuOpen(false);
                            if (matchedFav.screenId === 'ai-assistant') setIsAiPanelOpen(true);
                            else setActivePage(matchedFav.screenId);
                        }
                    }
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isShortcutModalOpen, capturingKey, isStartupModalOpen, isMenuOpen, isCapturingFavoriteKey, favorites]);

    const openShortcutModal = () => {
        setShortcutError('');
        setCapturingKey(null);
        setDraftShortcuts(shortcuts.map((s) => ({ ...s })));
        setIsShortcutModalOpen(true);
    };

    const openStartupModal = () => {
        setDraftStartupPage(startupPage || '');
        setIsStartupModalOpen(true);
    };

    const handleSaveShortcuts = async () => {
        try {
            setShortcutError('');
            const response = await apiFetch(SHORTCUTS_URL, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(draftShortcuts),
            });
            if (!response.ok) throw new Error((await response.text()) || 'Kısayollar kaydedilemedi.');
            setShortcuts(await response.json());
            setIsShortcutModalOpen(false);
        } catch (err) {
            setShortcutError(err.message);
        }
    };

    const handleResetShortcuts = async () => {
        try {
            setShortcutError('');
            const response = await apiFetch(`${SHORTCUTS_URL}/reset`, { method: 'POST' });
            if (!response.ok) throw new Error('Sıfırlama başarısız.');
            const resetData = await response.json();
            setShortcuts(resetData);
            setDraftShortcuts(resetData.map((s) => ({ ...s })));
        } catch (err) {
            setShortcutError(err.message);
        }
    };

    const handleSaveStartupPage = async () => {
        const response = await apiFetch(STARTUP_URL, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ startupPage: draftStartupPage }),
        });
        if (response.ok) {
            const data = await response.json();
            setStartupPage(data.startupPage || '');
            setIsStartupModalOpen(false);
        }
    };

    // Açık olan ekranı tek tıkla otomatik Sık Kullanılanlara ekle
    const currentReadyScreen = READY_SCREENS.find((s) => s.id === activePage);
    const isCurrentFavorite = favorites.some((f) => f.screenId === activePage);

    const handleQuickAddCurrentToFavorites = async () => {
        if (!currentReadyScreen || isCurrentFavorite || !hasPermission('settings.update')) return;

        try {
            const response = await apiFetch(FAVORITES_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    screenId: currentReadyScreen.id,
                    screenTitle: currentReadyScreen.label,
                    shortcutKey: null,
                }),
            });
            if (response.ok) {
                const created = await response.json();
                setFavorites((prev) => [...prev, created]);
            }
        } catch {
            // Bağlantı hatası olursa sessiz kal
        }
    };

    const toggleGroup = (key) => setExpandedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
    const toggleSubGroup = (key) => setExpandedSubGroups((prev) => ({ ...prev, [key]: !prev[key] }));

    const handleScreenClick = (screen) => {
        setIsMenuOpen(false);
        if (!canOpenScreen(screen.id)) return;
        if (screen.id === 'ai-assistant') {
            setIsAiPanelOpen(true);
            return;
        }
        if (screen.id === 'shortcuts') {
            openShortcutModal();
            return;
        }
        if (screen.id === 'startup-setting') {
            openStartupModal();
            return;
        }
        setActivePage(screen.id);
    };

    const handleGuideNavigate = (screenId) => {
        setIsMenuOpen(false);
        if (!canOpenScreen(screenId)) return;
        if (screenId === 'ai-assistant') {
            setIsAiPanelOpen(true);
            return;
        }
        if (screenId === 'shortcuts') {
            openShortcutModal();
            return;
        }
        if (screenId === 'startup-setting') {
            openStartupModal();
            return;
        }
        setActivePage(screenId);
    };

    let breadcrumb = [];
    let activeScreenObj = null;

    if (activePage === 'home') {
        breadcrumb = ['Ana Ekran'];
    } else if (activePage === 'help') {
        breadcrumb = ['Yardım', 'Kullanım Kılavuzu'];
    } else if (activePage === 'favorites') {
        breadcrumb = ['Sık Kullanılanlar'];
    } else {
        for (const group of MENU_TREE) {
            if (!group.children) continue;
            for (const child of group.children) {
                if (child.screens) {
                    const found = child.screens.find((s) => s.id === activePage);
                    if (found) {
                        breadcrumb = [group.label, child.label, found.label];
                        activeScreenObj = found;
                    }
                } else if (child.id === activePage) {
                    breadcrumb = [group.label, child.label];
                    activeScreenObj = child;
                }
            }
        }
    }

    const modalBusy = isShortcutModalOpen || isStartupModalOpen;

    const visibleMenuTree = MENU_TREE.map((group) => group.children
        ? { ...group, children: group.children.map((child) => child.screens
            ? { ...child, screens: child.screens.filter((screen) => canOpenScreen(screen.id)) }
            : child).filter((child) => child.screens ? child.screens.length > 0 : canOpenScreen(child.id)) }
        : group).filter((group) => !group.children || group.children.length > 0);
    const visibleReadyScreens = READY_SCREENS.filter((screen) => canOpenScreen(screen.id));

    const handleAuthenticated = (user) => { setCurrentPermissions(user.permissions); setAuthStatus({ state: 'authenticated', user }); };
    const handleLogout = () => {
        clearAccessToken();
        setCurrentPermissions([]);
        setAuthStatus({ state: 'login', user: null });
        setActivePage(null);
        setIsMenuOpen(false);
        setShortcuts([]);
        setFavorites([]);
        setStartupPage('');
    };

    if (authStatus.state === 'checking') return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: '#64748b', fontFamily: 'system-ui, sans-serif' }}>HYS oturumu kontrol ediliyor…</div>;
    if (authStatus.state === 'setup' || authStatus.state === 'login') return <AuthPage mode={authStatus.state} onAuthenticated={handleAuthenticated} />;
    if (authStatus.state === 'error') return <AuthPage mode="login" onAuthenticated={handleAuthenticated} />;

    return (
        <div style={{ width: '100%', minHeight: '100vh', backgroundColor: '#f1f5f9', fontFamily: 'system-ui, -apple-system, sans-serif' }}>
            {/* Üst Çubuk */}
            <header
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0 24px',
                    height: '56px',
                    backgroundColor: '#0f172a',
                    color: '#ffffff',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.18)',
                    position: 'sticky',
                    top: 0,
                    zIndex: 1500,
                    gap: '12px',
                }}
            >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                    <div
                        onClick={() => setActivePage('home')}
                        title="Ana Sayfaya Dön"
                        style={{ fontSize: '18px', fontWeight: '700', letterSpacing: '0.5px', cursor: 'pointer' }}
                    >
                        HYS <span style={{ fontSize: '12px', fontWeight: '400', color: '#94a3b8' }}>ERP</span>
                    </div>

                    <button
                        type="button"
                        onClick={() => setIsMenuOpen((prev) => !prev)}
                        title="Ana Menüyü Aç / Kapat"
                        style={{
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'center',
                            gap: '4px',
                            width: '36px',
                            height: '36px',
                            padding: '8px',
                            backgroundColor: isMenuOpen ? '#2563eb' : '#1e293b',
                            border: '1px solid #334155',
                            borderRadius: '6px',
                            cursor: 'pointer',
                        }}
                    >
                        <span style={{ display: 'block', width: '100%', height: '2px', backgroundColor: '#ffffff', borderRadius: '2px' }} />
                        <span style={{ display: 'block', width: '100%', height: '2px', backgroundColor: '#ffffff', borderRadius: '2px' }} />
                        <span style={{ display: 'block', width: '100%', height: '2px', backgroundColor: '#ffffff', borderRadius: '2px' }} />
                    </button>

                    <button
                        type="button"
                        onClick={() => { setIsMenuOpen(false); setActivePage('favorites'); }}
                        style={{
                            padding: '7px 12px',
                            borderRadius: '6px',
                            border: '1px solid #334155',
                            backgroundColor: activePage === 'favorites' ? '#2563eb' : '#1e293b',
                            color: '#fde68a',
                            fontSize: '13px',
                            fontWeight: '600',
                            cursor: 'pointer',
                        }}
                    >
                        ⭐ Sık Kullanılanlar
                    </button>

                    {/* Herhangi bir çalışma ekranı açıkken tek tıkla otomatik Sık Kullanılanlara ekle */}
                    {currentReadyScreen && hasPermission('settings.update') && (
                        <button
                            type="button"
                            onClick={handleQuickAddCurrentToFavorites}
                            disabled={isCurrentFavorite}
                            title={isCurrentFavorite ? `${currentReadyScreen.label} zaten sık kullanılanlarda` : `${currentReadyScreen.label} ekranını sık kullanılanlara ekle`}
                            aria-label={isCurrentFavorite ? `${currentReadyScreen.label} sık kullanılanlarda` : `${currentReadyScreen.label} ekranını sık kullanılanlara ekle`}
                            style={{
                                width: '36px',
                                height: '36px',
                                padding: 0,
                                borderRadius: '6px',
                                border: '1px solid #334155',
                                backgroundColor: isCurrentFavorite ? '#064e3b' : '#2563eb',
                                color: isCurrentFavorite ? '#a7f3d0' : '#ffffff',
                                fontSize: '20px',
                                fontWeight: '600',
                                cursor: isCurrentFavorite ? 'default' : 'pointer',
                            }}
                        >
                            {isCurrentFavorite ? '★' : '☆'}
                        </button>
                    )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginLeft: 'auto' }}>
                    <div style={{ fontSize: '13px', color: '#94a3b8', textAlign: 'right' }}>
                        {breadcrumb.slice(0, -1).join(' › ')}
                        {breadcrumb.length > 1 ? ' › ' : ''}
                        <strong style={{ color: '#ffffff' }}>{breadcrumb[breadcrumb.length - 1] || ''}</strong>
                    </div>
                    <button
                        type="button"
                        onClick={() => { setIsMenuOpen(false); setActivePage('help'); }}
                        title="Kullanım Kılavuzu"
                        aria-label="Kullanım Kılavuzu"
                        style={{ display: 'grid', placeItems: 'center', width: '36px', height: '36px', padding: 0, borderRadius: '6px', border: '1px solid #334155', backgroundColor: activePage === 'help' ? '#2563eb' : '#1e293b', color: '#e2e8f0', fontSize: '18px', cursor: 'pointer' }}
                    >
                        ❔
                    </button>
                    <button
                        type="button"
                        onClick={() => setIsAiPanelOpen((open) => !open)}
                        title={isAiPanelOpen ? 'Yapay Zeka Asistanını kapat' : 'Yapay Zeka Asistanını aç'}
                        aria-label={isAiPanelOpen ? 'Yapay Zeka Asistanını kapat' : 'Yapay Zeka Asistanını aç'}
                        style={{ display: 'grid', placeItems: 'center', minWidth: '36px', height: '36px', padding: '0 9px', borderRadius: '6px', border: '1px solid #334155', backgroundColor: isAiPanelOpen ? '#2563eb' : '#1e293b', color: '#e2e8f0', fontSize: '16px', cursor: 'pointer' }}
                    >
                        ✨
                    </button>
                    <span style={{ color: '#cbd5e1', fontSize: 12, whiteSpace: 'nowrap' }}>{authStatus.user?.displayName}</span>
                    <button type="button" onClick={handleLogout} title="Oturumu kapat" style={{ padding: '7px 10px', border: '1px solid #334155', borderRadius: 6, background: '#1e293b', color: '#e2e8f0', cursor: 'pointer' }}>Çıkış</button>
                </div>
            </header>

            {/* Sol Yan Açılır Ağaç Menü */}
            {isMenuOpen && (
                <>
                    <div
                        onClick={() => setIsMenuOpen(false)}
                        style={{ position: 'fixed', top: '56px', left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(15, 23, 42, 0.35)', zIndex: 1550 }}
                    />

                    <aside
                        style={{
                            position: 'fixed',
                            top: '56px',
                            left: 0,
                            bottom: 0,
                            width: '310px',
                            backgroundColor: '#0f172a',
                            color: '#f8fafc',
                            borderTop: '1px solid #1e293b',
                            boxShadow: '4px 0 24px rgba(0,0,0,0.3)',
                            overflowY: 'auto',
                            padding: '12px',
                            zIndex: 1600,
                            textAlign: 'left',
                        }}
                    >
                        <div style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.8px', color: '#64748b', padding: '4px 10px 10px' }}>
                            Ana Menü
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            {visibleMenuTree.map((group) => {
                                if (group.directScreenId) {
                                    const isActive = activePage === group.directScreenId;
                                    return (
                                        <button
                                            key={group.key}
                                            type="button"
                                            onClick={() => handleScreenClick({ id: group.directScreenId })}
                                            style={{
                                                width: '100%',
                                                display: 'flex',
                                                alignItems: 'center',
                                                padding: '10px 12px',
                                                backgroundColor: isActive ? '#2563eb' : 'transparent',
                                                color: '#fde68a',
                                                border: 'none',
                                                borderRadius: '8px',
                                                fontWeight: '600',
                                                fontSize: '14px',
                                                cursor: 'pointer',
                                                textAlign: 'left',
                                            }}
                                        >
                                            {group.icon} {group.label}
                                        </button>
                                    );
                                }

                                const isGroupOpen = !!expandedGroups[group.key];
                                return (
                                    <div key={group.key}>
                                        <button
                                            type="button"
                                            onClick={() => toggleGroup(group.key)}
                                            style={{
                                                width: '100%',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                padding: '10px 12px',
                                                backgroundColor: isGroupOpen ? '#1e293b' : 'transparent',
                                                color: '#f8fafc',
                                                border: 'none',
                                                borderRadius: '8px',
                                                fontWeight: '600',
                                                fontSize: '14px',
                                                cursor: 'pointer',
                                                textAlign: 'left',
                                            }}
                                        >
                                            <span>{group.icon} {group.label}</span>
                                            <span style={{ fontSize: '11px', color: '#94a3b8' }}>{isGroupOpen ? '▼' : '▶'}</span>
                                        </button>

                                        {isGroupOpen && (
                                            <div style={{ paddingLeft: '14px', marginTop: '4px', marginBottom: '6px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                                                {group.children.map((child) => {
                                                    if (child.screens) {
                                                        const isSubOpen = !!expandedSubGroups[child.key];
                                                        return (
                                                            <div key={child.key}>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => toggleSubGroup(child.key)}
                                                                    style={{
                                                                        width: '100%',
                                                                        display: 'flex',
                                                                        alignItems: 'center',
                                                                        justifyContent: 'space-between',
                                                                        padding: '8px 10px',
                                                                        backgroundColor: 'transparent',
                                                                        color: '#cbd5e1',
                                                                        border: 'none',
                                                                        borderRadius: '6px',
                                                                        fontWeight: '600',
                                                                        fontSize: '13px',
                                                                        cursor: 'pointer',
                                                                        textAlign: 'left',
                                                                    }}
                                                                >
                                                                    <span>{child.icon} {child.label}</span>
                                                                    <span style={{ fontSize: '10px', color: '#64748b' }}>{isSubOpen ? '▼' : '▶'}</span>
                                                                </button>

                                                                {isSubOpen && (
                                                                    <div style={{ paddingLeft: '14px', marginTop: '2px', display: 'flex', flexDirection: 'column', gap: '2px', borderLeft: '1px solid #334155', marginLeft: '12px' }}>
                                                                        {child.screens.map((screen) => {
                                                                            const isActive = activePage === screen.id;
                                                                            return (
                                                                                <button
                                                                                    key={screen.id}
                                                                                    type="button"
                                                                                    onClick={() => handleScreenClick(screen)}
                                                                                    style={{
                                                                                        width: '100%',
                                                                                        display: 'flex',
                                                                                        alignItems: 'center',
                                                                                        justifyContent: 'space-between',
                                                                                        padding: '8px 10px',
                                                                                        backgroundColor: isActive ? '#2563eb' : 'transparent',
                                                                                        color: isActive ? '#ffffff' : screen.ready ? '#e2e8f0' : '#64748b',
                                                                                        border: 'none',
                                                                                        borderRadius: '6px',
                                                                                        fontSize: '13px',
                                                                                        fontWeight: isActive ? '600' : '400',
                                                                                        cursor: 'pointer',
                                                                                        textAlign: 'left',
                                                                                    }}
                                                                                >
                                                                                    <span>{screen.label}</span>
                                                                                    {!screen.ready && (
                                                                                        <span style={{ fontSize: '10px', backgroundColor: '#1e293b', color: '#94a3b8', padding: '2px 5px', borderRadius: '4px' }}>
                                                                                            {screen.phase}
                                                                                        </span>
                                                                                    )}
                                                                                </button>
                                                                            );
                                                                        })}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        );
                                                    }

                                                    const isActive = activePage === child.id;
                                                    return (
                                                        <button
                                                            key={child.id}
                                                            type="button"
                                                            onClick={() => handleScreenClick(child)}
                                                            style={{
                                                                width: '100%',
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'space-between',
                                                                padding: '8px 10px',
                                                                backgroundColor: isActive ? '#2563eb' : 'transparent',
                                                                color: isActive ? '#ffffff' : child.ready ? '#e2e8f0' : '#64748b',
                                                                border: 'none',
                                                                borderRadius: '6px',
                                                                fontSize: '13px',
                                                                fontWeight: isActive ? '600' : '500',
                                                                cursor: 'pointer',
                                                                textAlign: 'left',
                                                            }}
                                                        >
                                                            <span>{child.icon} {child.label}</span>
                                                            {!child.ready && (
                                                                <span style={{ fontSize: '10px', backgroundColor: '#1e293b', color: '#94a3b8', padding: '2px 5px', borderRadius: '4px' }}>
                                                                    {child.phase}
                                                                </span>
                                                            )}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </aside>
                </>
            )}

            {/* Aktif Sayfa İçeriği */}
            <main className={isAiPanelOpen ? 'hys-page-shell' : undefined}>
                {activePage === null && (
                    <div style={{ padding: '64px 32px', textAlign: 'center', color: '#64748b' }}>
                        HYS ERP yükleniyor...
                    </div>
                )}

                {activePage === 'home' && (
                    <ScreenFrame>
                        <div style={{ minHeight: 'calc(100vh - 58px)', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', padding: '32px', backgroundColor: '#ffffff', color: '#334155' }}>
                            <h1 style={{ margin: '0 0 10px', fontSize: '26px', color: '#0f172a' }}>HYS ERP'ye Hoş Geldiniz</h1>
                            <p style={{ margin: '0 0 24px', color: '#64748b', fontSize: '15px' }}>
                                Sol üstteki <strong>☰</strong> menüsünden açmak istediğiniz ekranı seçebilirsiniz.
                            </p>

                            {favorites.filter((favorite) => canOpenScreen(favorite.screenId)).length > 0 && (
                                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'center', marginBottom: '20px' }}>
                                    {favorites.filter((favorite) => canOpenScreen(favorite.screenId)).map((fav) => (
                                    <button
                                        key={fav.id}
                                        type="button"
                                        onClick={() => fav.screenId === 'ai-assistant' ? setIsAiPanelOpen(true) : setActivePage(fav.screenId)}
                                        style={{ padding: '10px 16px', backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '8px', cursor: 'pointer', fontWeight: '600', color: '#1e293b', fontSize: '14px' }}
                                    >
                                        ⭐ {fav.screenTitle}
                                        {fav.shortcutKey && (
                                            <span style={{ marginLeft: '8px', fontSize: '11px', backgroundColor: '#dbeafe', color: '#1d4ed8', padding: '2px 6px', borderRadius: '4px' }}>
                                                {fav.shortcutKey}
                                            </span>
                                        )}
                                    </button>
                                ))}
                                </div>
                            )}

                            <div style={{ display: 'flex', gap: '10px' }}>
                                <button
                                    type="button"
                                    onClick={() => setIsMenuOpen(true)}
                                    style={{ padding: '10px 18px', backgroundColor: '#2563eb', color: '#ffffff', border: 'none', borderRadius: '6px', fontWeight: '600', cursor: 'pointer' }}
                                >
                                    ☰ Menüyü Aç
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setActivePage('favorites')}
                                    style={{ padding: '10px 18px', backgroundColor: '#f1f5f9', color: '#1e293b', border: '1px solid #cbd5e1', borderRadius: '6px', fontWeight: '600', cursor: 'pointer' }}
                                >
                                    ⭐ Sık Kullanılanları Yönet
                                </button>
                            </div>
                        </div>
                    </ScreenFrame>
                )}

                {activePage === 'favorites' && (
                    <ScreenFrame>
                        <FavoritesPage
                            favorites={favorites.filter((favorite) => canOpenScreen(favorite.screenId))}
                            availableScreens={visibleReadyScreens}
                            onFavoritesChange={setFavorites}
                            onNavigate={handleGuideNavigate}
                            onCapturingChange={setIsCapturingFavoriteKey}
                        />
                    </ScreenFrame>
                )}

                {activePage === 'help' && <ScreenFrame><UserGuidePage onNavigate={handleGuideNavigate} /></ScreenFrame>}

                {activePage === 'warehouses' && (
                    <ScreenFrame><WarehousesPage shortcutMap={shortcutMap} isShortcutModalOpen={modalBusy} /></ScreenFrame>
                )}
                {activePage === 'items' && (
                    <ItemsPage
                        shortcutMap={shortcutMap}
                        isShortcutModalOpen={modalBusy}
                        onOpenMovement={handleOpenMovement}
                    />
                )}
                {activePage === 'stock-movements' && (
                    <ScreenFrame>
                        <ItemMovementsPage
                            shortcutMap={shortcutMap}
                            isShortcutModalOpen={modalBusy}
                            initialEditMovementId={pendingEditTarget?.page === 'stock-movements' ? pendingEditTarget.movementId : null}
                            onClearPendingEdit={() => setPendingEditTarget(null)}
                        />
                    </ScreenFrame>
                )}
                {activePage === 'warehouse-transfer' && (
                    <ScreenFrame>
                        <WarehouseTransfersPage
                            shortcutMap={shortcutMap}
                            isShortcutModalOpen={modalBusy}
                            initialEditDocNo={pendingEditTarget?.page === 'warehouse-transfer' ? pendingEditTarget.documentNo : null}
                            onClearPendingEdit={() => setPendingEditTarget(null)}
                        />
                    </ScreenFrame>
                )}
                {activePage === 'excel-import' && <ScreenFrame><DataImportPage
                    shortcutMap={shortcutMap}
                    isShortcutModalOpen={modalBusy} /></ScreenFrame>}
                {activePage === 'integration-params' && <ScreenFrame><ExternalConnectionsPage /></ScreenFrame>}
                {activePage === 'asset-cards' && <ScreenFrame><FixedAssetsPage shortcutMap={shortcutMap} /></ScreenFrame>}
                {activePage === 'custody' && <ScreenFrame><AssetCustodiesPage /></ScreenFrame>}
                {activePage === 'contracts' && <ScreenFrame><SalesContractsPage /></ScreenFrame>}
                {activePage === 'progress-billing' && <ScreenFrame><ProgressBillingsPage /></ScreenFrame>}
                {WORK_ORDER_DEFINITION_SCREENS.map((screen) => activePage === screen.id && (
                    <ScreenFrame key={screen.id}>
                        <WorkOrderDefinitionsPage
                            kind={screen.kind}
                            title={screen.label}
                            shortcutMap={shortcutMap}
                            isShortcutModalOpen={modalBusy}
                        />
                    </ScreenFrame>
                ))}
                {activePage === 'user-admin' && <ScreenFrame><UserAdminPage /></ScreenFrame>}
                {activePage === 'permission-catalog' && <ScreenFrame><PermissionCatalogPage /></ScreenFrame>}
                {activePage === 'account-security' && <ScreenFrame><AccountSecurityPage /></ScreenFrame>}
                {activePage === 'appearance-settings' && <ScreenFrame><AppearanceSettingsPage value={appearance} onChange={setAppearance} /></ScreenFrame>}
                {activePage === 'audit-logs' && <ScreenFrame><AuditLogsPage /></ScreenFrame>}
                {activePage &&
                !['home', 'help', 'favorites', 'warehouses', 'items', 'stock-movements', 'warehouse-transfer', 'excel-import', 'integration-params', 'asset-cards', 'custody', 'contracts', 'progress-billing', 'ai-assistant', 'user-admin', 'permission-catalog', 'account-security', 'appearance-settings', 'audit-logs'].includes(activePage) &&
                !WORK_ORDER_DEFINITION_SCREENS.some((screen) => screen.id === activePage) && (
                        <div style={{ padding: '64px 32px', textAlign: 'center', color: '#475569' }}>
                            <h2 style={{ marginBottom: '8px' }}>{activeScreenObj?.label}</h2>
                            <p>Bu ekran yol haritamızda planlandı ({activeScreenObj?.phase}) ve sırası gelince buraya eklenecek.</p>
                        </div>
                    )}
            </main>

            <AIAssistantPage
                isOpen={isAiPanelOpen}
                onClose={() => setIsAiPanelOpen(false)}
                screenId={activePage || 'home'}
                screenTitle={breadcrumb[breadcrumb.length - 1] || 'Ana Ekran'}
                permissions={authStatus.user?.permissions || []}
                onNavigate={handleGuideNavigate}
            />

            {/* Ortak Kısayol Ayarları Popup'ı */}
            {isShortcutModalOpen && (
                <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.5)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 2500 }}>
                    <div style={{ width: 'min(520px, 94vw)', backgroundColor: '#ffffff', color: '#1e293b', borderRadius: '12px', padding: '24px', boxShadow: '0 12px 32px rgba(0,0,0,0.25)', textAlign: 'left' }}>
                        <h2 style={{ marginTop: 0, marginBottom: '6px', fontSize: '18px' }}>⌨ Kısayol Ayarları</h2>
                        <p style={{ marginTop: 0, marginBottom: '16px', fontSize: '13px', color: '#64748b' }}>
                            Değiştirmek istediğin kutuya tıkla ve klavyeden yeni kısayol tuşuna bas (Örn: F2, Alt+N, Ctrl+E).
                        </p>

                        {shortcutError && (
                            <div style={{ padding: '10px', marginBottom: '12px', backgroundColor: '#fee2e2', color: '#991b1b', borderRadius: '6px', fontSize: '13px' }}>
                                {shortcutError}
                            </div>
                        )}

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                            {draftShortcuts.map((item) => {
                                const isCapturing = capturingKey === item.actionKey;
                                return (
                                    <div key={item.actionKey} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', gap: '12px' }}>
                                        <div>
                                            <div style={{ fontWeight: '600', fontSize: '14px' }}>{item.actionName}</div>
                                            <div style={{ fontSize: '11px', color: '#64748b' }}>Varsayılan: {item.DefaultCombo || item.defaultCombo}</div>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() => setCapturingKey(item.actionKey)}
                                            style={{ minWidth: '170px', padding: '8px 12px', borderRadius: '6px', border: isCapturing ? '2px solid #2563eb' : '1px solid #cbd5e1', backgroundColor: isCapturing ? '#eff6ff' : '#ffffff', color: isCapturing ? '#1d4ed8' : '#1e293b', fontWeight: '600', fontSize: '13px', cursor: 'pointer' }}
                                        >
                                            {isCapturing ? 'Tuşa basın...' : item.keyCombo}
                                        </button>
                                    </div>
                                );
                            })}
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '20px', borderTop: '1px solid #e2e8f0', paddingTop: '14px', gap: '10px' }}>
                            <button type="button" onClick={handleResetShortcuts} style={{ padding: '8px 14px', backgroundColor: '#fef3c7', color: '#92400e', border: '1px solid #fcd34d', borderRadius: '6px', fontWeight: '600', fontSize: '13px', cursor: 'pointer' }}>
                                ↺ Varsayılanlara Sıfırla
                            </button>

                            <div style={{ display: 'flex', gap: '8px' }}>
                                <button type="button" onClick={() => { setCapturingKey(null); setIsShortcutModalOpen(false); }} style={{ padding: '9px 16px', backgroundColor: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1', borderRadius: '6px', fontWeight: '600', cursor: 'pointer' }}>
                                    İptal
                                </button>
                                <button type="button" onClick={handleSaveShortcuts} style={{ padding: '9px 18px', backgroundColor: '#2563eb', color: '#ffffff', border: 'none', borderRadius: '6px', fontWeight: '600', cursor: 'pointer' }}>
                                    Ayarları Kaydet
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Açılış Sayfası Tanımlama Popup'ı */}
            {isStartupModalOpen && (
                <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.5)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 2500 }}>
                    <div style={{ width: 'min(440px, 92vw)', backgroundColor: '#ffffff', color: '#1e293b', borderRadius: '12px', padding: '24px', boxShadow: '0 12px 32px rgba(0,0,0,0.25)', textAlign: 'left' }}>
                        <h2 style={{ marginTop: 0, marginBottom: '8px', fontSize: '18px' }}>🚀 Açılış Sayfası Ayarı</h2>
                        <p style={{ marginTop: 0, marginBottom: '16px', fontSize: '13px', color: '#64748b' }}>
                            Program ilk açıldığında hangi ekranın doğrudan karşılama yapacağını seçebilirsin.
                        </p>

                        <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', marginBottom: '6px' }}>
                            Varsayılan Açılış Ekranı
                        </label>
                        <select
                            value={draftStartupPage}
                            onChange={(e) => setDraftStartupPage(e.target.value)}
                            style={{ width: '100%', padding: '9px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: '#1e293b', marginBottom: '20px' }}
                        >
                            <option value="">Boş Sayfa (Menüden Seç)</option>
                            <option value="favorites">⭐ Sık Kullanılanlar</option>
                            {READY_SCREENS.map((s) => (
                                <option key={s.id} value={s.id}>{s.label}</option>
                            ))}
                        </select>

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid #e2e8f0', paddingTop: '14px' }}>
                            <button type="button" onClick={() => setIsStartupModalOpen(false)} style={{ padding: '9px 16px', backgroundColor: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1', borderRadius: '6px', fontWeight: '600', cursor: 'pointer' }}>
                                İptal (ESC)
                            </button>
                            <button type="button" onClick={handleSaveStartupPage} style={{ padding: '9px 18px', backgroundColor: '#2563eb', color: '#ffffff', border: 'none', borderRadius: '6px', fontWeight: '600', cursor: 'pointer' }}>
                                Kaydet
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default App;
