export const WORK_ORDER_DEFINITION_SCREENS = [
    { id: 'work-order-statuses', kind: 'status', label: 'İş Emri Durumları', permission: 'work-orders.menu', ready: true, favorite: true },
    { id: 'work-order-priorities', kind: 'priority', label: 'İş Emri Öncelikleri', permission: 'work-orders.menu', ready: true, favorite: true },
    { id: 'work-order-types', kind: 'type', label: 'İş Emri Türleri', permission: 'work-orders.menu', ready: true, favorite: true },
    { id: 'work-order-work-types', kind: 'work-type', label: 'İş Tipleri', permission: 'work-orders.menu', ready: true, favorite: true },
    { id: 'work-order-waiting-reasons', kind: 'waiting-reason', label: 'Bekleme Nedenleri', permission: 'work-orders.menu', ready: true, favorite: true },
];

export const HOME_SCREEN = {
    id: 'home',
    label: 'Ana Sayfa',
    public: true,
    aliases: ['ana ekran', 'başa dön'],
};

export const MENU_TREE = [
    {
        key: 'malzeme',
        label: 'Malzeme Yönetimi',
        icon: '📦',
        children: [
            { id: 'items', label: 'Malzeme Kartları', icon: '📋', permission: 'items.menu', ready: true, favorite: true, aliases: ['malzeme listesi', 'malzemeler', 'stok kartları'] },
            { id: 'stock-movements', label: 'Stok Hareketleri', icon: '🔄', permission: 'stock-movements.menu', ready: true, favorite: true, aliases: ['hareket fişleri'] },
            { id: 'warehouse-transfer', label: 'Depo Transfer', icon: '🚚', permission: 'warehouse-transfers.menu', ready: true, favorite: true, aliases: ['depo transferi', 'transfer listesi'] },
            {
                key: 'malzeme-tanimlar',
                label: 'Tanımlar',
                icon: '📁',
                screens: [
                    { id: 'warehouses', label: 'Depo Tanımları', ready: true, favorite: true, permission: 'warehouses.menu', aliases: ['depolar', 'depo yönetimi'] },
                ],
            },
        ],
    },
    {
        key: 'demirbas',
        label: 'Demirbaş & Zimmet',
        icon: '🏷',
        children: [
            { id: 'custody', label: 'Zimmet İşlemleri', icon: '🔄', ready: true, favorite: true, permission: 'asset-custodies.menu', aliases: ['zimmet listesi', 'zimmetler'] },
            {
                key: 'demirbas-tanimlar',
                label: 'Tanımlar',
                icon: '📁',
                screens: [
                    { id: 'asset-cards', label: 'Varlık Tanımları', ready: true, favorite: true, permission: 'fixed-assets.menu', aliases: ['demirbaş listesi', 'demirbaşlar', 'varlık listesi', 'varlıklar'] },
                ],
            },
        ],
    },
    {
        key: 'cari',
        label: 'Cari Yönetimi',
        icon: '👥',
        children: [
            { id: 'currents', label: 'Cari Kartları', icon: '📇', ready: true, favorite: true, permission: 'currents.menu', aliases: ['cari listesi', 'cari kartı', 'müşteri ve tedarikçi listesi'] },
            {
                key: 'cari-tanimlar',
                label: 'Tanımlar',
                icon: '📁',
                screens: [
                    { id: 'current-definitions', label: 'Cari Tanımları', ready: true, favorite: true, permission: 'currents.menu', aliases: ['cari tipi', 'cari kategorisi', 'ödeme şekli', 'ödeme vadesi'] },
                ],
            },
        ],
    },
    {
        key: 'finance',
        label: 'Finans Yönetimi',
        icon: '💰',
        children: [
            { id: 'finance-movements', label: 'Finans Hareketleri', icon: '💱', ready: true, favorite: true, permission: 'finance.menu', aliases: ['finans hareketleri', 'kasa hareketleri', 'cari finans hareketleri'] },
        ],
    },
    {
        key: 'maintenance',
        label: 'Bakım Yönetimi',
        icon: '🛠',
        children: [
            { id: 'work-orders', label: 'İş Emirleri', icon: '🛠', permission: 'work-orders.menu', ready: true, favorite: true, aliases: ['iş emirleri', 'bakım işleri', 'arıza kayıtları'] },
            {
                key: 'work-order-definitions',
                label: 'Tanımlar',
                icon: '📁',
                screens: WORK_ORDER_DEFINITION_SCREENS.map((screen) => ({ ...screen, ready: true, favorite: true })),
            },
        ],
    },
    {
        key: 'satis',
        label: 'Satış & Hakediş',
        icon: '📑',
        children: [
            { id: 'progress-billing', label: 'Hakediş & Satış İşlemleri', icon: '🔄', ready: true, favorite: true, permission: 'progress-billings.menu', aliases: ['hakediş listesi', 'hakediş işlemleri', 'hakedişler'] },
            {
                key: 'satis-tanimlar',
                label: 'Tanımlar',
                icon: '📁',
                screens: [
                    { id: 'contracts', label: 'Sözleşme & Birim Fiyat Tanımları', ready: true, favorite: true, permission: 'contracts.menu', aliases: ['sözleşme listesi', 'sözleşme tanımları', 'birim fiyat listesi'] },
                ],
            },
        ],
    },
    {
        key: 'sistem',
        label: 'Sistem',
        icon: '⚙',
        children: [
            { id: 'user-admin', label: '👥 Kullanıcı ve Yetki Yönetimi', ready: true, favorite: true, permission: 'users.manage', aliases: ['kullanıcı yetki ekranı', 'kullanıcı yönetimi', 'kullanıcı listesi', 'kullanıcılar', 'rol izinleri', 'rol listesi', 'roller', 'yetki grubu listesi', 'kullanıcı grupları', 'gruplar'] },
            { id: 'favorites', label: 'Sık Kullanılanlar', icon: '⭐', public: true, aliases: ['favoriler'] },
            { id: 'excel-import', label: 'Excel / Toplu Veri Aktarımı', icon: '📊', ready: true, favorite: true, permission: 'data-import.read', aliases: ['aktarım', 'veri aktarımı', 'excel aktarım', 'toplu veri aktarımı', 'excel içe aktarım'] },
            { id: 'ai-assistant', label: 'Yapay Zeka Asistanı', icon: '✨', ready: true, public: true, aliases: ['yapay zeka asistanı'] },
            { id: 'help', label: 'Kullanım Kılavuzu', icon: '❔', public: true, aliases: ['yardım ekranı'] },
            { id: 'audit-logs', label: 'İşlem Geçmişi', icon: '🧾', ready: true, favorite: true, permission: 'audit-logs.read', aliases: ['işlem kayıtları', 'denetim kayıtları', 'son işlemler', 'son kayıt'] },
            {
                key: 'sistem-tanimlar',
                label: 'Tanımlar',
                icon: '📁',
                screens: [
                    { id: 'integration-params', label: 'ERP / API Bağlantı Tanımları', ready: true, favorite: true, permission: 'integrations.menu', aliases: ['dış bağlantı tanımları', 'erp bağlantıları', 'api bağlantıları'] },
                    { id: 'shortcuts', label: '⌨ Kısayol Ayarları', ready: true, favorite: false, permission: 'settings.read', aliases: ['klavye kısayolları'] },
                    { id: 'startup-setting', label: '🚀 Açılış Sayfası Ayarı', ready: true, favorite: false, permission: 'settings.read', aliases: ['başlangıç sayfası'] },
                    { id: 'permission-catalog', label: 'Yetki Kataloğu', ready: true, favorite: true, permission: 'users.manage' },
                    { id: 'account-security', label: '🔐 Hesap Güvenliği', ready: true, favorite: true, permission: 'account-security.read', aliases: ['parola değiştirme', 'authenticator ayarları', 'iki faktörlü doğrulama'] },
                    { id: 'appearance-settings', label: '🎨 Görünüm ve Kişiselleştirme', ready: true, favorite: true, public: true, aliases: ['görünüm ayarları', 'tema ayarları', 'renk şeması', 'arayüz kişiselleştirme'] },
                ],
            },
        ],
    },
];

const collectScreens = (nodes, result = []) => {
    for (const node of nodes) {
        if (node.directScreenId) {
            result.push({ ...node, id: node.directScreenId });
        } else if (node.id) {
            result.push(node);
        }
        if (node.children) collectScreens(node.children, result);
        if (node.screens) collectScreens(node.screens, result);
    }
    return result;
};

export const getMenuScreens = (menuTree = MENU_TREE) => [
    HOME_SCREEN,
    ...collectScreens(menuTree),
];

export const getScreenById = (screenId, menuTree = MENU_TREE) => (
    getMenuScreens(menuTree).find((screen) => screen.id === screenId) || null
);

export const READY_SCREENS = getMenuScreens()
    .filter((screen) => screen.favorite)
    .map(({ id, label }) => ({ id, label }));
