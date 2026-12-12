import { apiFetch } from '../apiClient';
import { useEffect, useMemo, useRef, useState } from 'react';
import userGuide from '../data/userGuide.json';

const API_URL = 'https://localhost:7027/api/aiassistant';
const WAREHOUSES_URL = 'https://localhost:7027/api/warehouses';
const ITEMS_URL = 'https://localhost:7027/api/items';
const MOVEMENTS_URL = 'https://localhost:7027/api/itemmovements';
const ADMIN_URL = 'https://localhost:7027/api/admin';

const SCREEN_COMMANDS = [
    { id: 'items', label: 'Malzeme Kartları', aliases: ['malzeme listesi', 'malzeme kartlari', 'malzemeler', 'stok kartlari'] },
    { id: 'warehouses', label: 'Depo Yönetimi', aliases: ['depo listesi', 'depo yonetimi', 'depo tanimlari', 'depolar'] },
    { id: 'stock-movements', label: 'Stok Hareketleri', aliases: ['stok hareketleri', 'hareket fisleri'] },
    { id: 'warehouse-transfer', label: 'Depo Transfer', aliases: ['depo transfer', 'transfer listesi'] },
    { id: 'asset-cards', label: 'Demirbaş Tanımları', aliases: ['demirbas listesi', 'demirbas tanimlari', 'demirbaslar'] },
    { id: 'custody', label: 'Zimmet İşlemleri', aliases: ['zimmet listesi', 'zimmet islemleri', 'zimmetler'] },
    { id: 'contracts', label: 'Sözleşme & Birim Fiyat Tanımları', aliases: ['sozlesme listesi', 'sozlesme tanimlari', 'birim fiyat listesi'] },
    { id: 'progress-billing', label: 'Hakediş & Satış İşlemleri', aliases: ['hakedis listesi', 'hakedis islemleri', 'hakedisler'] },
    { id: 'user-admin', label: 'Kullanıcı ve Yetki Yönetimi', aliases: ['kullanici yetki ekrani', 'kullanici yonetimi', 'rol izinleri'] },
    { id: 'account-security', label: 'Hesap Güvenliği', aliases: ['hesap guvenligi', 'parola degistirme', 'authenticator ayarlari', 'iki faktorlu dogrulama'] },
    { id: 'appearance-settings', label: 'Görünüm ve Kişiselleştirme', aliases: ['gorunum ayarlari', 'tema ayarlari', 'renk semasi', 'arayuz kisellestirme'] },
    { id: 'excel-import', label: 'Excel / Toplu Veri Aktarımı', aliases: ['excel aktarim', 'toplu veri aktarimi'] },
];

const normalizeTurkish = (value) => value
    .toLocaleLowerCase('tr-TR')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ı/g, 'i');

const SCREEN_PERMISSIONS = {
    items: 'items.read', 'stock-movements': 'stock-movements.read', 'warehouse-transfer': 'warehouse-transfers.read',
    warehouses: 'warehouses.read', 'excel-import': 'data-import.read', 'integration-params': 'integrations.read',
    'asset-cards': 'fixed-assets.read', custody: 'asset-custodies.read', contracts: 'contracts.read',
    'progress-billing': 'progress-billings.read', 'user-admin': 'users.manage',
};

const findNavigationCommand = (value, permissions = []) => {
    const normalized = normalizeTurkish(value);
    if (!/\b(ac|goster|listele|liste|getir|gec|git|goruntule)\b/.test(normalized)) return null;
    return SCREEN_COMMANDS
        .flatMap((screen) => screen.aliases.map((alias) => ({ screen, alias: normalizeTurkish(alias) })))
        .filter(({ screen, alias }) => normalized.includes(alias) && (!SCREEN_PERMISSIONS[screen.id] || permissions.includes(SCREEN_PERMISSIONS[screen.id])))
        .sort((left, right) => right.alias.length - left.alias.length)[0]?.screen || null;
};

const isUserPermissionCommand = (value) => {
    const normalized = normalizeTurkish(value);
    return (/\b(yetki|izin)\b/u.test(normalized) && /\b(ver|ata|ekle|al|kaldir|cikar|sil|geri)\b/u.test(normalized)) ||
        (/\b(rolu(nu)? ata|rolu(nu)? ver|rolune ata|role ata|rolune gecir|rol ata)\b/u.test(normalized)) ||
        (/\b(kullanic\w*|hesap)\b.*\b(olustur|ac)\b/u.test(normalized)) ||
        (/\b(gru[pb]\w*|rol\w*)\b.*\b(olustur|ac)\b/u.test(normalized)) ||
        (/\b(grubuna|gruba)\b.*\b(ekle|ata|ver|kaldir|cikar)\b/u.test(normalized));
};

const parsePermissionOperation = (value) => {
    const normalized = normalizeTurkish(value);
    return /\b(kaldir|kaldirma|cikar|sil|silme|al|geri al)\b/u.test(normalized) ? 'revoke' : 'grant';
};

const resolvePermissionCode = (value, definitions) => {
    const normalized = normalizeTurkish(value);
    const modules = [
        { keys: ['depo transfer', 'transfer'], prefix: 'warehouse-transfers' },
        { keys: ['depo'], prefix: 'warehouses' },
        { keys: ['malzeme', 'stok kart'], prefix: 'items' },
        { keys: ['stok hareket', 'hareket fis'], prefix: 'stock-movements' },
        { keys: ['demirbas'], prefix: 'fixed-assets' },
        { keys: ['zimmet'], prefix: 'asset-custodies' },
        { keys: ['sozlesme', 'birim fiyat'], prefix: 'contracts' },
        { keys: ['hakedis'], prefix: 'progress-billings' },
        { keys: ['excel aktar', 'veri aktar'], prefix: 'data-import' },
        { keys: ['dis baglanti', 'entegrasyon'], prefix: 'integrations' },
        { keys: ['yapay zeka', 'ai stok'], prefix: 'ai.stock' },
        { keys: ['kullanici', 'rol', 'yetki yonet'], prefix: 'users' },
        { keys: ['ayar'], prefix: 'settings' },
    ];
    const module = modules.find((entry) => entry.keys.some((key) => normalized.includes(key)));
    if (!module) return null;

    const capability = normalized.match(/\b(onay|onayla|onaylama|olusturma|ekleme|duzenleme|guncelleme|degistirme|silme|kaldirma|listeleme|gosterme|goruntuleme|okuma)\s+(?:izni|yetkisi)\b/u)?.[1];
    const action = capability === 'onay' || capability === 'onayla' || capability === 'onaylama' ? 'approve'
        : ['olusturma', 'ekleme'].includes(capability) ? 'create'
            : ['duzenleme', 'guncelleme', 'degistirme'].includes(capability) ? 'update'
                : ['silme', 'kaldirma'].includes(capability) ? 'delete'
                    : ['listeleme', 'gosterme', 'goruntuleme', 'okuma'].includes(capability) ? 'read'
                        : /\b(onay|onayla|onaylama)\b/u.test(normalized) ? 'approve'
                            : /\b(olustur|olusturma|ekle|ekleme|yeni|uygula|aktar)\b/u.test(normalized) ? 'create'
                                : /\b(duzenle|guncelle|degistir|degistirme|yonet|yonetme)\b/u.test(normalized) ? 'update'
                                    : /\b(sil|silme|kaldir|cikar)\b/u.test(normalized) ? 'delete' : 'read';
    const resolvedAction = module.prefix === 'users' ? 'manage'
        : module.prefix === 'integrations' && action !== 'read' ? 'manage'
            : module.prefix === 'data-import' && action === 'create' ? 'execute' : action;
    const code = `${module.prefix}.${resolvedAction}`;
    return definitions.some((definition) => definition.code === code) ? code : null;
};

const resolveUsers = (value, users) => {
    const normalized = normalizeTurkish(value);
    return users
        .filter((user) => [user.userName, user.displayName].some((name) => {
            const candidate = normalizeTurkish(name || '');
            return candidate.length > 2 && normalized.includes(candidate);
        }))
        .sort((left, right) => right.displayName.length - left.displayName.length);
};

const resolveRole = (value, roles) => {
    const normalized = normalizeTurkish(value);
    return roles
        .filter((role) => normalizeTurkish(role.name).length > 2 && normalized.includes(normalizeTurkish(role.name)))
        .sort((left, right) => right.name.length - left.name.length)[0] || null;
};

const resolveGroup = (value, groups) => {
    const normalized = normalizeTurkish(value);
    return groups
        .filter((group) => normalizeTurkish(group.name).length > 1 && normalized.includes(normalizeTurkish(group.name)))
        .sort((left, right) => right.name.length - left.name.length)[0] || null;
};

const parseCreationName = (value, entity) => {
    const pattern = entity === 'group'
        ? /(.+?)\s+(?:kullan[ıi]c[ıi]s[ıi]\s+)?grup(?:u)?\s+(?:oluştur|olustur|aç|ac)\b/iu
        : /(.+?)\s+rol(?:u|ü)?\s+(?:oluştur|olustur|aç|ac)\b/iu;
    return value.match(pattern)?.[1]?.trim().replace(/^(?:yeni\s+)/iu, '') || '';
};

const parseUserCreation = (value) => {
    const username = value.match(/([\p{L}\p{N}._-]+)\s+kullan[ıi]c[ıi]s[ıi]\s+(?:oluştur|olustur|aç|ac)\b/iu)?.[1]?.trim();
    const password = value.match(/(?:parola|şifre|sifre)(?:s[ıi])?\s+([^\s]+)(?:\s+olsun)?/iu)?.[1]?.trim();
    if (!username || !password) return null;
    const displayName = value.match(/(?:adi|ad soyadi|gorunen adi)\s+(.+?)(?:\s+(?:kullanici|parola|sifre)\b|$)/iu)?.[1]?.trim();
    return { userName: username, displayName: displayName || username, password };
};

const redactSensitiveText = (value) => value.replace(/((?:parola|şifre|sifre)(?:s[ıi])?\s+)[^\s]+/iu, '$1[maskelendi]');

const parseWarehouseCreationCommand = (value) => {
    const normalized = normalizeTurkish(value);
    const isWarehouseCreation = /depo\p{L}*/u.test(normalized) && /\b(olustur|ekle|tanimla|ac|kaydet)\b/u.test(normalized);
    if (!isWarehouseCreation) return { isCommand: false, action: null };

    const patterns = [
        /(?:^|\s)([\p{L}\p{N}][\p{L}\p{N}._/-]*)\s+kod(?:u|lu)(?:\s+ile)?\s+(.+?)(?:\s+(?:oluştur|ekle|tanımla|aç|kaydet))?[\s.!?]*$/iu,
        /kod(?:u)?\s*[:=]?\s*([\p{L}\p{N}][\p{L}\p{N}._/-]*).*?(?:adı|ad|ismi)\s*[:=]?\s*(.+?)(?:\s+(?:oluştur|ekle|tanımla|aç|kaydet))?[\s.!?]*$/iu,
    ];
    const match = patterns.map((pattern) => value.match(pattern)).find(Boolean);
    if (!match) return { isCommand: true, action: null };

    const code = match[1].trim();
    const name = match[2]
        .trim()
        .replace(/\s+deposu(?:nu)?$/iu, '')
        .replace(/\s+depoyu$/iu, '');
    if (!code || !name || name.length > 120 || code.length > 50) return { isCommand: true, action: null };
    const sourceType = /\bkaynak\s+manuel\b/iu.test(value) ? 1 : 5;
    return { isCommand: true, action: { type: 'create_warehouse', code, name, location: null, sourceType, status: 'pending' } };
};

const parseItemCreationCommand = (value) => {
    const normalized = normalizeTurkish(value);
    const isCommand = /\bmalzeme\w*\b/u.test(normalized) && /\b(olustur|ekle|tanimla|ac|kaydet)\b/u.test(normalized);
    if (!isCommand) return { isCommand: false, action: null };

    const patterns = [
        /(?:^|\s)([\p{L}\p{N}][\p{L}\p{N}._/-]*)\s+kod(?:u|lu)(?:\s+ile)?\s+(.+?)\s+malzeme(?:si)?\s+(?:kartini\s+)?(?:oluştur|olustur|ekle|tanımla|tanimla|aç|ac|kaydet)\b/iu,
        /kod(?:u)?\s*[:=]?\s*([\p{L}\p{N}._/-]+).*?(?:adı|adi|ad)\s*[:=]?\s*(.+?)(?:\s+(?:malzeme(?:si)?\s+)?(?:oluştur|olustur|ekle|tanımla|tanimla|aç|ac|kaydet))\b/iu,
    ];
    const match = patterns.map((pattern) => value.match(pattern)).find(Boolean);
    if (!match) return { isCommand: true, action: null };

    const code = match[1].trim();
    const details = match[2].trim();
    const name = details.replace(/\s+(?:malzeme\w*|kart\w*)$/iu, '').trim();
    const unit = value.match(/\bbirimi\s+([\p{L}]+)\b/iu)?.[1] || 'Adet';
    const category = value.match(/\bkategorisi\s+(.+?)(?:\s+(?:minimum\s+stok|malzeme|kart|oluştur|olustur|ekle|aç|ac)\b|$)/iu)?.[1]?.trim() || 'Genel';
    const minimumStockLevelText = value.match(/\bminimum\s+stok(?:\s+seviyesi)?\s+(\d+(?:[.,]\d+)?)/iu)?.[1];
    const minimumStockLevel = minimumStockLevelText ? Number(minimumStockLevelText.replace(',', '.')) : 0;
    if (!code || !name || code.length > 50 || name.length > 150 || unit.length > 30 || category.length > 100 || !Number.isFinite(minimumStockLevel) || minimumStockLevel < 0)
        return { isCommand: true, action: null };
    return { isCommand: true, action: { type: 'create_item', code, name, unit, category, minimumStockLevel, status: 'pending' } };
};

const parseTransferCommand = (value) => {
    const normalized = normalizeTurkish(value);
    const isCommand = /\btransfer\w*\b/u.test(normalized) && /\bdepo\w*\b/u.test(normalized);
    if (!isCommand) return { isCommand: false, action: null };

    const targetFirstMatch = value.match(/(.+?)\s+deposuna\s+(.+?)\s+deposundan\s+([\p{L}\p{N}._/-]+)\s+kod(?:u|lu)\s+malzeme(?:den|sinden)?\s+(\d+(?:[.,]\d+)?)\s+(?:adet|kg|gr|g|lt|l|mt|m|kutu|paket)?/iu);
    if (targetFirstMatch) {
        const toWarehouse = targetFirstMatch[1].trim();
        const fromWarehouse = targetFirstMatch[2].trim();
        const itemCode = targetFirstMatch[3].trim();
        const quantity = Number(targetFirstMatch[4].replace(',', '.'));
        if (itemCode && fromWarehouse && toWarehouse && Number.isFinite(quantity) && quantity > 0)
            return { isCommand: true, action: { type: 'create_transfer', itemCode, quantity, fromWarehouse, toWarehouse, status: 'pending' } };
    }

    const patterns = [
        /([\p{L}\p{N}._/-]+)\s+kod(?:u|lu)(?:\s+ile)?\s+(\d+(?:[.,]\d+)?)\s+(?:[\p{L}]+\s+)?(.+?)\s+deposundan\s+(.+?)\s+deposuna\b/iu,
        /(.+?)\s+deposundan\s+(.+?)\s+deposuna\s+([\p{L}\p{N}._/-]+)\s+kod(?:u|lu)\s+(\d+(?:[.,]\d+)?)\s+(?:adet|kg|gr|g|lt|l|mt|m|kutu|paket)?/iu,
    ];
    const firstMatch = value.match(patterns[0]);
    const match = firstMatch || value.match(patterns[1]);
    if (!match) return { isCommand: true, action: null };
    const isReversePattern = !firstMatch;
    const itemCode = (isReversePattern ? match[3] : match[1]).trim();
    const quantity = Number((isReversePattern ? match[4] : match[2]).replace(',', '.'));
    const fromWarehouse = (isReversePattern ? match[1] : match[3]).trim();
    const toWarehouse = (isReversePattern ? match[2] : match[4]).trim();
    if (!itemCode || !fromWarehouse || !toWarehouse || !Number.isFinite(quantity) || quantity <= 0)
        return { isCommand: true, action: null };
    return { isCommand: true, action: { type: 'create_transfer', itemCode, quantity, fromWarehouse, toWarehouse, status: 'pending' } };
};

const QUICK_QUESTIONS = [
    'Bu ekranda neler yapabilirim?',
    'Bu ekrandaki işlemleri adım adım açıklar mısın?',
    'Bu ekrandaki bir hata mesajını nasıl çözebilirim?',
];

export default function AIAssistantPage({ isOpen, onClose, screenId, screenTitle, permissions = [], onNavigate = () => {} }) {
    const [draft, setDraft] = useState('');
    const [conversation, setConversation] = useState({ screenId: null, messages: [] });
    const [sending, setSending] = useState(false);
    const [configured, setConfigured] = useState(false);
    const [statusUnavailable, setStatusUnavailable] = useState('');
    const [errorState, setErrorState] = useState({ screenId: null, message: '' });
    const [navigationNotice, setNavigationNotice] = useState(null);
    const [creatingMessageIndex, setCreatingMessageIndex] = useState(null);
    const listRef = useRef(null);
    const messages = conversation.screenId === screenId ? conversation.messages : [];
    const apiError = errorState.screenId === screenId ? errorState.message : '';
    const localCommandAvailable = Boolean(findNavigationCommand(draft, permissions) || parseWarehouseCreationCommand(draft).isCommand || parseItemCreationCommand(draft).isCommand || parseTransferCommand(draft).isCommand || (isUserPermissionCommand(draft) && permissions.includes('users.manage')));

    const guideEntry = useMemo(
        () => userGuide.find((item) => item.screenId === screenId),
        [screenId]
    );

    useEffect(() => {
        let cancelled = false;
        let retryTimer;

        const loadStatus = async () => {
            try {
                const response = await apiFetch(`${API_URL}/status`);
                if (response.status === 404) {
                    throw new Error('AI API ucu bulunamadı. HYS projesini Rebuild edip yeniden başlatın.');
                }
                if (!response.ok) throw new Error(`HYS API durum kontrolü başarısız oldu (HTTP ${response.status}).`);
                const status = await response.json();
                if (cancelled) return;
                setConfigured(status.configured === true);
                setStatusUnavailable('');
                window.clearInterval(retryTimer);
            } catch (error) {
                if (cancelled) return;
                setConfigured(false);
                setStatusUnavailable(error.message === 'Failed to fetch'
                    ? 'HYS API’ye https://localhost:7027 adresinden erişilemiyor. HYS projesinin başlatıldığını kontrol ediyorum…'
                    : error.message);
            }
        };

        loadStatus();
        retryTimer = window.setInterval(loadStatus, 3000);
        return () => { cancelled = true; };
    }, []);

    useEffect(() => {
        if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
    }, [messages, sending]);

    const sendMessage = async (text = draft) => {
        const question = text.trim();
        if (!question || sending) return;

        if (isUserPermissionCommand(question)) {
            const userMessage = { role: 'user', content: redactSensitiveText(question) };
            setDraft('');
            setNavigationNotice(null);
            setErrorState({ screenId, message: '' });
            if (!permissions.includes('users.manage')) {
                setConversation({ screenId, messages: [...messages, userMessage, { role: 'assistant', content: 'Kullanıcı ve rol yetkilerini yönetme izniniz yok. İsteğiniz Gemini’ye gönderilmedi.' }] });
                return;
            }

            setConversation({ screenId, messages: [...messages, userMessage] });
            setSending(true);
            try {
                const [usersResponse, rolesResponse, permissionResponse] = await Promise.all([
                    apiFetch(`${ADMIN_URL}/users`),
                    apiFetch(`${ADMIN_URL}/roles`),
                    apiFetch(`${ADMIN_URL}/permissions`),
                ]);
                const groupsResponse = await apiFetch(`${ADMIN_URL}/groups`);
                if (!usersResponse.ok || !rolesResponse.ok || !permissionResponse.ok || !groupsResponse.ok)
                    throw new Error('Kullanıcı, rol veya izin bilgileri alınamadı.');
                const [users, roles, permissionGroups, groups] = await Promise.all([
                    usersResponse.json(), rolesResponse.json(), permissionResponse.json(), groupsResponse.json(),
                ]);
                const definitions = permissionGroups.flatMap((group) => group.permissions || []);
                const matchingUsers = resolveUsers(question, users);
                const targetUser = matchingUsers.length === 1 ? matchingUsers[0] : null;
                const targetRole = resolveRole(question, roles);
                const targetGroup = resolveGroup(question, groups);
                const permissionCode = resolvePermissionCode(question, definitions);
                const normalizedQuestion = normalizeTurkish(question);
                const isRoleAssignment = /\b(rolu(nu)? ata|rolu(nu)? ver|rolune ata|role ata|rolune gecir|rol ata)\b/u.test(normalizedQuestion) ||
                    (/\brol\w*\b/u.test(normalizedQuestion) && /\b(grubuna|gruba)\b/u.test(normalizedQuestion) && /\b(ata|atama|gecir)\b/u.test(normalizedQuestion)) ||
                    (/\b(kullanic\w*|kisiy\w*)\b/u.test(normalizedQuestion) && /\brol\w*\b/u.test(normalizedQuestion) && /\b(ata|ver|gecir)\b/u.test(normalizedQuestion));
                const groupTargetRequested = /\b(gru[pb]\w*|rol\w*|tum kullanicilara)\b/u.test(normalizeTurkish(question));
                let action = null;

                const parsedNewUser = /\b(kullanic\w*|hesap)\b.*\b(olustur|ac)\b/u.test(normalizedQuestion) ? parseUserCreation(question) : null;
                if (parsedNewUser) {
                    if (parsedNewUser.password.length < 10) {
                        action = { type: 'invalid_request', message: 'Yeni parola en az 10 karakter olmalı. Parola bu oturumda tutuldu ve Gemini’ye gönderilmedi.' };
                    } else {
                        action = {
                            type: 'create_user', ...parsedNewUser, roles: roles,
                            selectedRoleId: targetRole?.id || roles.find((role) => !role.isSystemAdmin)?.id || '',
                            status: 'pending',
                        };
                    }
                } else if (/\b(gru[pb]\w*|rol\w*)\b.*\b(olustur|ac)\b/u.test(normalizedQuestion) && /\bgru[pb]\w*\b/u.test(normalizedQuestion)) {
                    const name = parseCreationName(question, 'group');
                    action = name ? { type: 'create_group', name, roles, selectedRoleId: targetRole?.id || '', status: 'pending' }
                        : { type: 'invalid_request', message: 'Grup adını açıkça belirt. Örnek: “Satın Alma grubu oluştur”.' };
                } else if (/\brol\w*\b.*\b(olustur|ac)\b/u.test(normalizedQuestion)) {
                    const name = parseCreationName(question, 'role');
                    action = name ? { type: 'create_role', name, status: 'pending' }
                        : { type: 'invalid_request', message: 'Rol adını açıkça belirt. Örnek: “Depo Sorumlusu rolü oluştur”.' };
                } else if (targetUser && targetGroup && /\b(grubuna|gruba)\b/u.test(normalizedQuestion) && /\b(ekle|dahil et)\b/u.test(normalizedQuestion) && !permissionCode) {
                    action = { type: 'add_user_to_group', user: targetUser, group: targetGroup, status: 'pending' };
                } else if (isRoleAssignment && targetRole && groupTargetRequested && !targetGroup) {
                    action = { type: 'choose_group_role_assignment', groups, roles: roles.filter((role) => !role.isSystemAdmin), selectedGroupId: '', selectedRoleId: targetRole.id, status: 'pending' };
                } else if (isRoleAssignment && targetRole && targetGroup && !targetUser) {
                    action = { type: 'assign_group_role', role: targetRole, group: targetGroup, status: 'pending' };
                } else if (targetUser?.isSystemAdmin || (targetRole?.isSystemAdmin && !isRoleAssignment)) {
                    action = null;
                } else if (isRoleAssignment) {
                    action = targetUser && targetRole && !targetUser.isSystemAdmin
                        ? { type: 'assign_user_role', user: targetUser, role: targetRole, status: 'pending' }
                        : {
                            type: 'choose_role_assignment',
                            users: users.filter((user) => !user.isSystemAdmin),
                            roles,
                            selectedUserId: targetUser?.id || '',
                            selectedRoleId: targetRole?.id || '',
                            status: 'pending',
                        };
                } else if (permissionCode && targetGroup && groupTargetRequested) {
                    const definition = definitions.find((item) => item.code === permissionCode);
                    const permissionOverrides = targetGroup.permissionOverrides || [];
                    action = {
                        type: 'update_group_permission', group: targetGroup, permissionCode,
                        permissionName: definition?.name || permissionCode,
                        isGranted: parsePermissionOperation(question) === 'grant',
                        currentPermissionOverrides: permissionOverrides,
                        affectedUsers: targetGroup.userIds?.length || 0,
                        status: 'pending',
                    };
                } else if (permissionCode && targetRole && groupTargetRequested && !targetRole.isSystemAdmin && !targetRole.permissionCodes.includes('users.manage')) {
                    const definition = definitions.find((item) => item.code === permissionCode);
                    action = {
                        type: 'update_role_permission', role: targetRole, permissionCode,
                        permissionName: definition?.name || permissionCode,
                        isGranted: parsePermissionOperation(question) === 'grant',
                        affectedUsers: users.filter((user) => user.roleId === targetRole.id).length,
                        currentPermissionCodes: targetRole.permissionCodes,
                        status: 'pending',
                    };
                } else if (permissionCode && targetUser && !groupTargetRequested && !targetUser.isSystemAdmin) {
                    const definition = definitions.find((item) => item.code === permissionCode);
                    action = {
                        type: 'update_user_permission', user: targetUser, permissionCode,
                        permissionName: definition?.name || permissionCode,
                        isGranted: parsePermissionOperation(question) === 'grant',
                        status: 'pending',
                    };
                } else if (permissionCode) {
                    const definition = definitions.find((item) => item.code === permissionCode);
                    action = {
                        type: 'choose_permission_target', permissionCode,
                        permissionName: definition?.name || permissionCode,
                        isGranted: parsePermissionOperation(question) === 'grant',
                        users: users.filter((user) => !user.isSystemAdmin),
                        roles: roles.filter((role) => !role.isSystemAdmin && !role.permissionCodes.includes('users.manage')),
                        groups,
                        targetType: groupTargetRequested ? (/\bgru[pb]\w*\b/u.test(normalizedQuestion) ? 'group' : 'role') : 'user',
                        targetId: targetRole?.id || targetUser?.id || '',
                        status: 'pending',
                    };
                }

                const assistantMessage = action
                    ? { role: 'assistant', content: action.type === 'invalid_request' ? action.message : 'Yönetim işlemi taslağı hazır. Kapsamı kontrol edip onayla; bu komut Gemini’ye gönderilmedi.', action }
                    : { role: 'assistant', content: targetUser?.isSystemAdmin || (targetRole?.isSystemAdmin && !isRoleAssignment)
                        ? 'Sistem Yöneticisi hesabının ve rol grubunun yetkileri sabittir; bu değişiklik uygulanmadı.'
                        : groupTargetRequested && targetRole?.permissionCodes.includes('users.manage')
                            ? 'Yönetici rolü tam yetkilidir ve grup olarak daraltılamaz. Tek kullanıcıya özel istisna vermek için kullanıcı adını belirt.'
                            : matchingUsers.length > 1 && !permissionCode
                        ? 'Bu adla birden fazla kullanıcı buldum. Yanlış hesaba yetki vermemek için kullanıcı adını da yaz. Yetki komutu Gemini’ye gönderilmedi.'
                        : 'İsteği güvenli biçimde eşleştiremedim. Kullanıcı adını, rol/grup adını ve izin türünü açıkça belirt. Örnek: “Ayşe Yılmaz’a depo oluşturma yetkisi ver” veya “Depo Sorumlusu rol grubuna depo oluşturma yetkisi ver”. Bu komut Gemini’ye gönderilmedi.' };
                setConversation({ screenId, messages: [...messages, userMessage, assistantMessage] });
            } catch (error) {
                setConversation({ screenId, messages: [...messages, userMessage, { role: 'assistant', content: error.message }] });
            } finally {
                setSending(false);
            }
            return;
        }

        const navigationTarget = findNavigationCommand(question, permissions);
        if (navigationTarget) {
            setDraft('');
            setNavigationNotice({ screenId: navigationTarget.id, text: `${navigationTarget.label} ekranını açıyorum.` });
            onNavigate(navigationTarget.id);
            return;
        }

        const warehouseCommand = parseWarehouseCreationCommand(question);
        if (warehouseCommand.isCommand) {
            const userMessage = { role: 'user', content: question };
            const canCreateWarehouse = permissions.includes('warehouses.create') && permissions.includes('warehouses.read');
            const assistantMessage = !canCreateWarehouse
                ? { role: 'assistant', content: 'Depo oluşturma işlemi için depo görüntüleme ve depo oluşturma yetkisi gerekiyor. İsteğin Gemini’ye gönderilmedi.' }
                : warehouseCommand.action
                ? { role: 'assistant', content: 'Depo taslağı yerel olarak hazırlandı; bu bilgiler Gemini’ye gönderilmedi. Kaydetmeden önce kontrol edip onayla.', action: warehouseCommand.action }
                : { role: 'assistant', content: 'Depo taslağını çıkaramadım. Örneğin “1200 kodu ile Hammadde Deposunu oluştur” biçiminde kod ve adı birlikte yaz.' };
            setConversation({ screenId, messages: [...messages, userMessage, assistantMessage] });
            setDraft('');
            setNavigationNotice(null);
            setErrorState({ screenId, message: '' });
            return;
        }

        const itemCommand = parseItemCreationCommand(question);
        if (itemCommand.isCommand) {
            const canCreateItem = permissions.includes('items.create') && permissions.includes('items.read');
            const assistantMessage = !canCreateItem
                ? { role: 'assistant', content: 'Malzeme kartı oluşturmak için malzeme görüntüleme ve oluşturma yetkisi gerekiyor. İsteğin Gemini’ye gönderilmedi.' }
                : itemCommand.action
                    ? { role: 'assistant', content: 'Malzeme kartı taslağı hazır. Kaydetmeden önce bilgileri kontrol edip onayla; bu komut Gemini’ye gönderilmedi.', action: itemCommand.action }
                    : { role: 'assistant', content: 'Malzeme kartı bilgisini eşleştiremedim. Örnek: “MLZ-101 kodu ile Çimento malzemesi oluştur, birimi kg, minimum stok 20”. Bu komut Gemini’ye gönderilmedi.' };
            setConversation({ screenId, messages: [...messages, { role: 'user', content: question }, assistantMessage] });
            setDraft('');
            setNavigationNotice(null);
            setErrorState({ screenId, message: '' });
            return;
        }

        const transferCommand = parseTransferCommand(question);
        if (transferCommand.isCommand) {
            const canTransfer = permissions.includes('warehouse-transfers.create') && permissions.includes('warehouse-transfers.read') && permissions.includes('items.read') && permissions.includes('warehouses.read');
            const assistantMessage = !canTransfer
                ? { role: 'assistant', content: 'Transfer için transfer oluşturma ve görüntüleme, malzeme görüntüleme ve depo görüntüleme yetkileri gerekiyor. İsteğin Gemini’ye gönderilmedi.' }
                : transferCommand.action
                    ? { role: 'assistant', content: 'Transfer taslağı hazır. Kaynak, hedef, malzeme ve miktarı kontrol edip onayla; stok kontrolünü HYS API yapacak. Bu komut Gemini’ye gönderilmedi.', action: transferCommand.action }
                    : { role: 'assistant', content: 'Transfer bilgisini eşleştiremedim. Örnekler: “MLZ-101 kodu ile 5 kg A deposundan B deposuna transfer et” veya “1000 deposuna 3000 deposundan 1000 kodlu malzemeden 5 adet transfer et”. Bu komut Gemini’ye gönderilmedi.' };
            setConversation({ screenId, messages: [...messages, { role: 'user', content: question }, assistantMessage] });
            setDraft('');
            setNavigationNotice(null);
            setErrorState({ screenId, message: '' });
            return;
        }

        const nextMessages = [...messages, { role: 'user', content: question }];
        setConversation({ screenId, messages: nextMessages });
        setDraft('');
        setSending(true);
        setNavigationNotice(null);
        setErrorState({ screenId, message: '' });

        try {
            const response = await apiFetch(`${API_URL}/chat`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    screenId,
                    screenTitle,
                    screenSummary: guideEntry?.summary || '',
                    screenSteps: guideEntry?.steps || [],
                    messages: nextMessages.slice(-8),
                }),
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(result.message || 'Yanıt alınamadı.');
            setConversation((current) => current.screenId === screenId
                ? { ...current, messages: [...current.messages, { role: 'assistant', content: result.answer, action: result.action || null, source: result.source || '' }] }
                : current);
        } catch (error) {
            const message = error.message.includes('Failed to fetch')
                ? 'HYS API bağlantısı kurulamadı. API projesinin çalıştığını kontrol edin.'
                : error.message;
            setErrorState({ screenId, message });
        } finally {
            setSending(false);
        }
    };

    const updateMessageAction = (messageIndex, transform) => {
        setConversation((current) => current.screenId === screenId
            ? {
                ...current,
                messages: current.messages.map((message, index) => index === messageIndex
                    ? { ...message, action: transform(message.action) }
                    : message),
            }
            : current);
    };

    const confirmWarehouseCreation = async (messageIndex, action) => {
        if (creatingMessageIndex !== null) return;
        setCreatingMessageIndex(messageIndex);
        updateMessageAction(messageIndex, (current) => ({ ...current, status: 'saving', error: '' }));

        try {
            const listResponse = await apiFetch(WAREHOUSES_URL);
            if (!listResponse.ok) throw new Error('Depo listesi alınamadı; kayıt oluşturulmadı.');
            const existingWarehouses = await listResponse.json();
            const duplicate = existingWarehouses.find((warehouse) =>
                String(warehouse.code).trim().toLocaleLowerCase('tr-TR') === action.code.trim().toLocaleLowerCase('tr-TR'));
            if (duplicate) {
                updateMessageAction(messageIndex, (current) => ({ ...current, status: 'exists', existingId: duplicate.id }));
                return;
            }

            const response = await apiFetch(WAREHOUSES_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    code: action.code.trim(),
                    name: action.name.trim(),
                    location: action.location?.trim() || null,
                    sourceType: action.sourceType || 5,
                    externalReferenceId: null,
                    isActive: true,
                }),
            });
            if (!response.ok) {
                const responseText = await response.text();
                throw new Error(responseText || 'Depo kaydedilemedi.');
            }
            const created = await response.json();
            updateMessageAction(messageIndex, (current) => ({ ...current, status: 'created', createdId: created.id }));
        } catch (error) {
            updateMessageAction(messageIndex, (current) => ({ ...current, status: 'error', error: error.message }));
        } finally {
            setCreatingMessageIndex(null);
        }
    };

    const confirmItemCreation = async (messageIndex, action) => {
        if (creatingMessageIndex !== null) return;
        setCreatingMessageIndex(messageIndex);
        updateMessageAction(messageIndex, (current) => ({ ...current, status: 'saving', error: '' }));
        try {
            const listResponse = await apiFetch(ITEMS_URL);
            if (!listResponse.ok) throw new Error('Malzeme listesi alınamadı; kayıt oluşturulmadı.');
            const existingItems = await listResponse.json();
            if (existingItems.some((item) => String(item.code).trim().toLocaleLowerCase('tr-TR') === action.code.trim().toLocaleLowerCase('tr-TR'))) {
                updateMessageAction(messageIndex, (current) => ({ ...current, status: 'exists' }));
                return;
            }
            const response = await apiFetch(ITEMS_URL, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    code: action.code.trim(), name: action.name.trim(), unit: action.unit.trim(),
                    category: action.category.trim(), minimumStockLevel: action.minimumStockLevel,
                    isActive: true, sourceType: 1, externalReferenceId: null,
                }),
            });
            if (!response.ok) throw new Error((await response.text()) || 'Malzeme kaydedilemedi.');
            const created = await response.json();
            updateMessageAction(messageIndex, (current) => ({ ...current, status: 'created', createdId: created.id }));
        } catch (error) {
            updateMessageAction(messageIndex, (current) => ({ ...current, status: 'error', error: error.message }));
        } finally {
            setCreatingMessageIndex(null);
        }
    };

    const confirmTransferCreation = async (messageIndex, action) => {
        if (creatingMessageIndex !== null) return;
        setCreatingMessageIndex(messageIndex);
        updateMessageAction(messageIndex, (current) => ({ ...current, status: 'saving', error: '' }));
        try {
            const [itemsResponse, warehousesResponse] = await Promise.all([apiFetch(ITEMS_URL), apiFetch(WAREHOUSES_URL)]);
            if (!itemsResponse.ok || !warehousesResponse.ok) throw new Error('Malzeme veya depo listesi alınamadı; transfer oluşturulmadı.');
            const [items, warehouses] = await Promise.all([itemsResponse.json(), warehousesResponse.json()]);
            const itemMatches = items.filter((item) => [item.code, item.name].some((value) => normalizeTurkish(value || '') === normalizeTurkish(action.itemCode)));
            const fromMatches = warehouses.filter((warehouse) => [warehouse.code, warehouse.name].some((value) => normalizeTurkish(value || '') === normalizeTurkish(action.fromWarehouse)));
            const toMatches = warehouses.filter((warehouse) => [warehouse.code, warehouse.name].some((value) => normalizeTurkish(value || '') === normalizeTurkish(action.toWarehouse)));
            if (itemMatches.length !== 1) throw new Error(itemMatches.length ? 'Malzeme birden fazla kayıtla eşleşti; kodunu açıkça yaz.' : `“${action.itemCode}” kodlu malzeme bulunamadı.`);
            if (fromMatches.length !== 1) throw new Error(fromMatches.length ? 'Kaynak depo birden fazla kayıtla eşleşti; depo kodunu yaz.' : `“${action.fromWarehouse}” kaynak deposu bulunamadı.`);
            if (toMatches.length !== 1) throw new Error(toMatches.length ? 'Hedef depo birden fazla kayıtla eşleşti; depo kodunu yaz.' : `“${action.toWarehouse}” hedef deposu bulunamadı.`);
            const response = await apiFetch(`${MOVEMENTS_URL}/transfer`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    movementDate: new Date().toISOString(), fromWarehouseId: fromMatches[0].id,
                    toWarehouseId: toMatches[0].id, itemId: itemMatches[0].id, quantity: action.quantity,
                    unitPrice: 0, description: 'HYS AI Asistanı üzerinden oluşturuldu', sourceType: 5,
                }),
            });
            if (!response.ok) {
                const message = await response.text();
                try { throw new Error(JSON.parse(message).message || message); }
                catch (error) { if (error instanceof SyntaxError) throw new Error(message || 'Transfer kaydedilemedi.'); throw error; }
            }
            const result = await response.json();
            updateMessageAction(messageIndex, (current) => ({ ...current, status: 'created', documentNo: result.documentNo || result.DocumentNo }));
        } catch (error) {
            updateMessageAction(messageIndex, (current) => ({ ...current, status: 'error', error: error.message }));
        } finally {
            setCreatingMessageIndex(null);
        }
    };

    const confirmPermissionAction = async (messageIndex, action) => {
        if (creatingMessageIndex !== null) return;
        let selectedAction = action;
        if (action.type === 'choose_permission_target') {
            const selectedTarget = action.targetType === 'role'
                ? action.roles.find((role) => String(role.id) === String(action.targetId))
                : action.targetType === 'group'
                    ? action.groups.find((group) => String(group.id) === String(action.targetId))
                    : action.users.find((user) => String(user.id) === String(action.targetId));
            if (!selectedTarget) {
                updateMessageAction(messageIndex, (current) => ({ ...current, error: 'Önce etkilenecek kullanıcıyı veya rol grubunu seç.' }));
                return;
            }
            selectedAction = action.targetType === 'role'
                ? {
                    type: 'update_role_permission', role: selectedTarget, permissionCode: action.permissionCode,
                    permissionName: action.permissionName, isGranted: action.isGranted,
                    affectedUsers: action.users.filter((user) => user.roleId === selectedTarget.id).length,
                    currentPermissionCodes: selectedTarget.permissionCodes, status: action.status,
                }
                : action.targetType === 'group'
                    ? {
                        type: 'update_group_permission', group: selectedTarget, permissionCode: action.permissionCode,
                        permissionName: action.permissionName, isGranted: action.isGranted,
                        currentPermissionOverrides: selectedTarget.permissionOverrides || [],
                        affectedUsers: selectedTarget.userIds?.length || 0, status: action.status,
                    }
                    : {
                    type: 'update_user_permission', user: selectedTarget, permissionCode: action.permissionCode,
                    permissionName: action.permissionName, isGranted: action.isGranted, status: action.status,
                };
        } else if (action.type === 'choose_role_assignment') {
            const selectedUser = action.users.find((user) => String(user.id) === String(action.selectedUserId));
            const selectedRole = action.roles.find((role) => String(role.id) === String(action.selectedRoleId));
            if (!selectedUser || !selectedRole) {
                updateMessageAction(messageIndex, (current) => ({ ...current, error: 'Rol atamak için hem kullanıcıyı hem rolü seç.' }));
                return;
            }
            selectedAction = { type: 'assign_user_role', user: selectedUser, role: selectedRole, status: action.status };
        } else if (action.type === 'choose_group_role_assignment') {
            const selectedGroup = action.groups.find((group) => String(group.id) === String(action.selectedGroupId));
            const selectedRole = action.roles.find((role) => String(role.id) === String(action.selectedRoleId));
            if (!selectedGroup || !selectedRole) {
                updateMessageAction(messageIndex, (current) => ({ ...current, error: 'Gruba rol atamak için hem grubu hem rolü seç.' }));
                return;
            }
            selectedAction = { type: 'assign_group_role', group: selectedGroup, role: selectedRole, status: action.status };
        }

        setCreatingMessageIndex(messageIndex);
        updateMessageAction(messageIndex, (current) => ({ ...current, status: 'saving', error: '' }));

        try {
            let response;
            if (selectedAction.type === 'update_user_permission') {
                response = await apiFetch(`${ADMIN_URL}/users/${selectedAction.user.id}/permissions/${encodeURIComponent(selectedAction.permissionCode)}`, {
                    method: 'PUT', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ isGranted: selectedAction.isGranted }),
                });
            } else if (selectedAction.type === 'update_group_permission') {
                const permissionOverrides = selectedAction.currentPermissionOverrides.filter((item) => item.permissionCode !== selectedAction.permissionCode);
                permissionOverrides.push({ permissionCode: selectedAction.permissionCode, isGranted: selectedAction.isGranted });
                response = await apiFetch(`${ADMIN_URL}/groups/${selectedAction.group.id}`, {
                    method: 'PUT', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name: selectedAction.group.name, roleId: selectedAction.group.roleId || null, permissionOverrides }),
                });
            } else if (selectedAction.type === 'update_role_permission') {
                const permissionCodes = selectedAction.currentPermissionCodes.filter((code) => code !== selectedAction.permissionCode);
                if (selectedAction.isGranted) permissionCodes.push(selectedAction.permissionCode);
                response = await apiFetch(`${ADMIN_URL}/roles/${selectedAction.role.id}`, {
                    method: 'PUT', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name: selectedAction.role.name, permissionCodes }),
                });
            } else if (selectedAction.type === 'create_user') {
                const role = selectedAction.roles.find((item) => String(item.id) === String(selectedAction.selectedRoleId));
                if (!role) throw new Error('Kullanıcı için önce rol seçin.');
                response = await apiFetch(`${ADMIN_URL}/users`, {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ userName: selectedAction.userName, displayName: selectedAction.displayName, password: selectedAction.password, roleId: role.id, isActive: true }),
                });
            } else if (selectedAction.type === 'create_role') {
                response = await apiFetch(`${ADMIN_URL}/roles`, {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name: selectedAction.name, permissionCodes: [] }),
                });
            } else if (selectedAction.type === 'create_group') {
                const roleId = selectedAction.selectedRoleId ? Number(selectedAction.selectedRoleId) : null;
                response = await apiFetch(`${ADMIN_URL}/groups`, {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name: selectedAction.name, roleId, permissionOverrides: [] }),
                });
            } else if (selectedAction.type === 'add_user_to_group') {
                response = await apiFetch(`${ADMIN_URL}/groups/${selectedAction.group.id}/users/${selectedAction.user.id}`, { method: 'POST' });
            } else if (selectedAction.type === 'assign_group_role') {
                response = await apiFetch(`${ADMIN_URL}/groups/${selectedAction.group.id}`, {
                    method: 'PUT', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name: selectedAction.group.name, roleId: selectedAction.role.id, permissionOverrides: selectedAction.group.permissionOverrides || [] }),
                });
            } else {
                response = await apiFetch(`${ADMIN_URL}/users/${selectedAction.user.id}`, {
                    method: 'PUT', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        userName: selectedAction.user.userName,
                        displayName: selectedAction.user.displayName,
                        password: null,
                        roleId: selectedAction.role.id,
                        isActive: selectedAction.user.isActive,
                    }),
                });
            }

            const result = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(result.message || 'Yetki işlemi uygulanamadı.');
            updateMessageAction(messageIndex, (current) => ({ ...current, status: 'completed', result, password: undefined, error: '' }));
        } catch (error) {
            updateMessageAction(messageIndex, (current) => ({ ...current, status: 'error', error: error.message }));
        } finally {
            setCreatingMessageIndex(null);
        }
    };

    if (!isOpen) return null;

    return (
        <>
            <style>{`
                .hys-page-shell { min-width: 0; margin-right: 380px; transition: margin-right 180ms ease; }
                .hys-ai-panel { position: fixed; z-index: 1400; top: 56px; right: 0; bottom: 0; width: min(380px, 100vw); display: flex; flex-direction: column; background: #fff; border-left: 1px solid #cbd5e1; box-shadow: -8px 0 24px #0f172a12; }
                @media (max-width: 900px) { .hys-page-shell { margin-right: 0; } .hys-ai-panel { top: 56px; width: min(390px, 100vw); } }
            `}</style>
            <aside className="hys-ai-panel" aria-label="HYS Yapay Zeka Asistanı">
                <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 16px', borderBottom: '1px solid #e2e8f0', background: '#f8fafc' }}>
                    <div>
                        <strong style={{ color: '#0f172a', fontSize: 15 }}>✨ HYS Asistanı</strong>
                        <div style={{ color: '#64748b', fontSize: 12, marginTop: 3 }}>Şu an: {screenTitle || 'Ana Ekran'}</div>
                    </div>
                    <button type="button" onClick={onClose} aria-label="Asistanı kapat" title="Asistanı kapat" style={{ border: 0, background: 'transparent', color: '#64748b', fontSize: 22, cursor: 'pointer' }}>×</button>
                </header>

                <div style={{ padding: '9px 14px', background: '#fffbeb', color: '#92400e', fontSize: 11, lineHeight: 1.5, borderBottom: '1px solid #fde68a' }}>
                    Gemini’ye yazdığınız sorular Google’a gönderilebilir. Kayıt ve yetki değişiklikleri yalnızca HYS API üzerinden, gerekli izniniz ve açık onayınızla uygulanır. Şifre veya gereksiz kişisel/veri bilgisi yazmayın.
                </div>
                {!configured && (
                    <div style={{ padding: '9px 14px', background: '#fff7ed', color: '#9a3412', fontSize: 11, lineHeight: 1.55, borderBottom: '1px solid #fed7aa' }}>
                        {statusUnavailable
                            ? statusUnavailable
                            : <>Gemini API anahtarı tanımlanmamış. <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noreferrer" style={{ color: '#7c2d12' }}>Google AI Studio’dan anahtar alın</a>; Visual Studio Terminalinde <code>dotnet user-secrets set "Gemini:ApiKey" "API_ANAHTARINIZ" --project HYS</code> komutunu çalıştırıp HYS API'yi yeniden başlatın.</>}
                    </div>
                )}

                <div ref={listRef} style={{ flex: 1, overflowY: 'auto', padding: 14, background: '#f8fafc' }}>
                    {navigationNotice?.screenId === screenId && <div role="status" style={{ margin: '8px 0', padding: 12, borderRadius: 9, background: '#ecfdf5', color: '#166534', fontSize: 13 }}>{navigationNotice.text}</div>}
                    {messages.length === 0 && navigationNotice?.screenId !== screenId && (
                        <div style={{ marginTop: 8 }}>
                            <div style={{ padding: 13, borderRadius: 10, background: '#fff', border: '1px solid #e2e8f0', color: '#334155', fontSize: 13, lineHeight: 1.6 }}>
                                Açık olan <strong>{screenTitle || 'Ana Ekran'}</strong> ekranına göre yardımcı olabilirim. Ekran açma ve yetki komutları yerel olarak değerlendirilir; yazma işlemleri HYS API’nin izin kontrolünden geçer ve onayınızı gerektirir. {permissions.includes('ai.stock.read') && permissions.includes('items.read') && permissions.includes('stock-movements.read') ? 'Stok özetini rol izinleriniz kapsamında sorgulayabilirim.' : 'Stok verileri yalnızca gerekli izinler varsa sorgulanabilir.'}
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginTop: 12 }}>
                                {QUICK_QUESTIONS.map((question) => (
                                    <button key={question} type="button" disabled={sending || !configured} onClick={() => sendMessage(question)} style={{ textAlign: 'left', padding: '9px 10px', border: '1px solid #cbd5e1', borderRadius: 8, background: '#fff', color: '#334155', fontSize: 12, cursor: configured ? 'pointer' : 'not-allowed', opacity: configured ? 1 : 0.6 }}>{question}</button>
                                ))}
                            </div>
                        </div>
                    )}
                    {messages.map((message, index) => (
                        <div key={`${index}-${message.role}`} style={{ display: 'flex', flexDirection: 'column', alignItems: message.role === 'user' ? 'flex-end' : 'flex-start', marginTop: 10 }}>
                            <div style={{ maxWidth: '90%', whiteSpace: 'pre-wrap', padding: '10px 12px', borderRadius: 10, background: message.role === 'user' ? '#dbeafe' : '#fff', border: `1px solid ${message.role === 'user' ? '#bfdbfe' : '#e2e8f0'}`, color: '#1e293b', fontSize: 13, lineHeight: 1.55 }}>{message.content}</div>
                            {message.source && <div style={{ maxWidth: '90%', marginTop: 4, paddingLeft: 4, color: '#64748b', fontSize: 10 }}>Kaynak: {message.source}</div>}
                            {message.action?.type === 'create_warehouse' && (
                                <div style={{ width: 'min(100%, 310px)', boxSizing: 'border-box', marginTop: 8, padding: 12, border: '1px solid #cbd5e1', borderRadius: 9, background: '#fff' }}>
                                    <strong style={{ display: 'block', marginBottom: 8, color: '#0f172a', fontSize: 13 }}>Depo oluşturma onayı</strong>
                                    <div style={{ color: '#334155', fontSize: 12, lineHeight: 1.7 }}>
                                        <div><b>Kod:</b> {message.action.code}</div>
                                        <div><b>Ad:</b> {message.action.name}</div>
                                        <div><b>Konum:</b> {message.action.location || 'Belirtilmedi'}</div>
                                        <div><b>Kaynak:</b> {message.action.sourceType === 1 ? 'Manuel' : 'Yapay Zekâ'}</div>
                                    </div>
                                    {['pending', 'error'].includes(message.action.status) && <select aria-label="Depo kaynak türü" value={message.action.sourceType || 5} onChange={(event) => updateMessageAction(index, (current) => ({ ...current, sourceType: Number(event.target.value) }))} style={{ width: '100%', marginTop: 9, padding: 7, border: '1px solid #cbd5e1', borderRadius: 6 }}>
                                        <option value="5">Yapay Zekâ</option><option value="1">Manuel</option>
                                    </select>}
                                    {message.action.status === 'pending' || !message.action.status || message.action.status === 'error' ? (
                                        <div style={{ display: 'flex', gap: 7, marginTop: 10 }}>
                                            <button type="button" disabled={creatingMessageIndex !== null} onClick={() => confirmWarehouseCreation(index, message.action)} style={{ padding: '7px 10px', border: 0, borderRadius: 6, background: '#15803d', color: '#fff', fontSize: 12, fontWeight: 600, cursor: creatingMessageIndex !== null ? 'wait' : 'pointer' }}>
                                                {message.action.status === 'error' ? 'Tekrar dene' : message.action.status === 'saving' ? 'Kaydediliyor…' : 'Depoyu oluştur'}
                                            </button>
                                            <button type="button" disabled={creatingMessageIndex !== null} onClick={() => updateMessageAction(index, (current) => ({ ...current, status: 'cancelled' }))} style={{ padding: '7px 10px', border: '1px solid #cbd5e1', borderRadius: 6, background: '#fff', color: '#334155', fontSize: 12, cursor: 'pointer' }}>Vazgeç</button>
                                        </div>
                                    ) : null}
                                    {message.action.status === 'saving' && <div style={{ marginTop: 8, color: '#475569', fontSize: 12 }}>Depo kaydediliyor…</div>}
                                    {message.action.status === 'created' && (
                                        <div style={{ marginTop: 9, color: '#166534', fontSize: 12 }}>
                                            Depo oluşturuldu.
                                            <button type="button" onClick={() => onNavigate('warehouses')} style={{ display: 'block', marginTop: 7, padding: '6px 9px', border: 0, borderRadius: 6, background: '#dcfce7', color: '#166534', cursor: 'pointer' }}>Depo listesini aç</button>
                                        </div>
                                    )}
                                    {message.action.status === 'exists' && (
                                        <div style={{ marginTop: 9, color: '#9a3412', fontSize: 12 }}>
                                            Bu kodda depo zaten var; tekrar oluşturmadım.
                                            <button type="button" onClick={() => onNavigate('warehouses')} style={{ display: 'block', marginTop: 7, padding: '6px 9px', border: 0, borderRadius: 6, background: '#ffedd5', color: '#9a3412', cursor: 'pointer' }}>Depo listesini aç</button>
                                        </div>
                                    )}
                                    {message.action.status === 'cancelled' && <div style={{ marginTop: 8, color: '#64748b', fontSize: 12 }}>Depo oluşturma iptal edildi.</div>}
                                    {message.action.error && <div role="alert" style={{ marginTop: 8, color: '#b91c1c', fontSize: 12 }}>{message.action.error}</div>}
                                </div>
                            )}
                            {['create_item', 'create_transfer'].includes(message.action?.type) && (
                                <div style={{ width: 'min(100%, 310px)', boxSizing: 'border-box', marginTop: 8, padding: 12, border: '1px solid #cbd5e1', borderRadius: 9, background: '#fff' }}>
                                    <strong style={{ display: 'block', marginBottom: 8, color: '#0f172a', fontSize: 13 }}>{message.action.type === 'create_item' ? 'Malzeme kartı oluşturma onayı' : 'Depo transferi onayı'}</strong>
                                    <div style={{ color: '#334155', fontSize: 12, lineHeight: 1.7 }}>
                                        {message.action.type === 'create_item' ? <>
                                            <div><b>Kod:</b> {message.action.code}</div><div><b>Ad:</b> {message.action.name}</div>
                                            <div><b>Birim / kategori:</b> {message.action.unit} / {message.action.category}</div>
                                            <div><b>Minimum stok:</b> {message.action.minimumStockLevel}</div>
                                        </> : <>
                                            <div><b>Malzeme kodu:</b> {message.action.itemCode}</div><div><b>Miktar:</b> {message.action.quantity}</div>
                                            <div><b>Kaynak:</b> {message.action.fromWarehouse}</div><div><b>Hedef:</b> {message.action.toWarehouse}</div>
                                        </>}
                                    </div>
                                    {['pending', 'error'].includes(message.action.status) && <div style={{ display: 'flex', gap: 7, marginTop: 10 }}>
                                        <button type="button" disabled={creatingMessageIndex !== null} onClick={() => message.action.type === 'create_item' ? confirmItemCreation(index, message.action) : confirmTransferCreation(index, message.action)} style={{ padding: '7px 10px', border: 0, borderRadius: 6, background: '#15803d', color: '#fff', fontSize: 12, fontWeight: 600, cursor: creatingMessageIndex !== null ? 'wait' : 'pointer' }}>{message.action.status === 'error' ? 'Tekrar dene' : message.action.type === 'create_item' ? 'Malzemeyi oluştur' : 'Transferi kaydet'}</button>
                                        <button type="button" disabled={creatingMessageIndex !== null} onClick={() => updateMessageAction(index, (current) => ({ ...current, status: 'cancelled' }))} style={{ padding: '7px 10px', border: '1px solid #cbd5e1', borderRadius: 6, background: '#fff', color: '#334155', fontSize: 12, cursor: 'pointer' }}>Vazgeç</button>
                                    </div>}
                                    {message.action.status === 'saving' && <div style={{ marginTop: 8, color: '#475569', fontSize: 12 }}>İşlem kaydediliyor…</div>}
                                    {message.action.status === 'created' && <div style={{ marginTop: 8, color: '#166534', fontSize: 12 }}>{message.action.type === 'create_item' ? 'Malzeme kartı oluşturuldu.' : `Transfer kaydedildi${message.action.documentNo ? ` (${message.action.documentNo})` : ''}.`}</div>}
                                    {message.action.status === 'exists' && <div style={{ marginTop: 8, color: '#9a3412', fontSize: 12 }}>Bu malzeme kodu zaten kayıtlı; yeniden oluşturmadım.</div>}
                                    {message.action.status === 'cancelled' && <div style={{ marginTop: 8, color: '#64748b', fontSize: 12 }}>İşlem iptal edildi.</div>}
                                    {message.action.error && <div role="alert" style={{ marginTop: 8, color: '#b91c1c', fontSize: 12 }}>{message.action.error}</div>}
                                </div>
                            )}
                            {['update_user_permission', 'update_role_permission', 'update_group_permission', 'assign_user_role', 'assign_group_role', 'choose_permission_target', 'choose_role_assignment', 'choose_group_role_assignment', 'create_user', 'create_role', 'create_group', 'add_user_to_group', 'invalid_request'].includes(message.action?.type) && (
                                <div style={{ width: 'min(100%, 310px)', boxSizing: 'border-box', marginTop: 8, padding: 12, border: '1px solid #cbd5e1', borderRadius: 9, background: '#fff' }}>
                                    <strong style={{ display: 'block', marginBottom: 8, color: '#0f172a', fontSize: 13 }}>{message.action.type === 'invalid_request' ? 'İstek bilgisi' : 'Yönetim işlemi onayı'}</strong>
                                    <div style={{ color: '#334155', fontSize: 12, lineHeight: 1.7 }}>
                                        <div><b>İşlem:</b> {({
                                            create_user: 'Kullanıcı oluştur', create_role: 'Rol oluştur', create_group: 'Grup oluştur',
                                            add_user_to_group: 'Kullanıcıyı gruba ekle', assign_group_role: 'Gruba rol ata',
                                            update_group_permission: 'Grup iznini değiştir', update_role_permission: 'Rol iznini değiştir',
                                            update_user_permission: 'Kullanıcı iznini değiştir', assign_user_role: 'Kullanıcıya rol ata',
                                            choose_permission_target: 'İzin hedefi seç', choose_role_assignment: 'Rol atama hedefi seç',
                                            choose_group_role_assignment: 'Gruba rol atama hedefi seç',
                                            invalid_request: 'Eksik veya geçersiz bilgi',
                                        })[message.action.type]}</div>
                                        {message.action.type === 'invalid_request' && <div>{message.action.message}</div>}
                                        {message.action.type === 'create_user' && <div><b>Kullanıcı:</b> {message.action.userName} · parola gizli</div>}
                                        {['create_role', 'create_group'].includes(message.action.type) && <div><b>Ad:</b> {message.action.name}</div>}
                                        {message.action.type === 'add_user_to_group' && <div><b>Hedef:</b> {message.action.user.displayName} → {message.action.group.name}</div>}
                                        {message.action.type === 'assign_group_role' && <div><b>Hedef:</b> {message.action.group.name} · {message.action.role.name}</div>}
                                        <div><b>Hedef:</b> {['update_role_permission', 'assign_group_role'].includes(message.action.type)
                                            ? `Rol grubu: ${message.action.role?.name || message.action.group?.name}`
                                            : message.action.type === 'update_group_permission'
                                                ? `Kullanıcı grubu: ${message.action.group.name}`
                                            : message.action.type === 'choose_permission_target'
                                                ? (message.action.targetType === 'role'
                                                    ? `Rol grubu: ${message.action.roles.find((role) => String(role.id) === String(message.action.targetId))?.name || 'Seçiniz'}`
                                                    : message.action.targetType === 'group'
                                                        ? `Kullanıcı grubu: ${message.action.groups.find((group) => String(group.id) === String(message.action.targetId))?.name || 'Seçiniz'}`
                                                        : message.action.users.find((user) => String(user.id) === String(message.action.targetId))?.displayName || 'Seçiniz')
                                            : ['choose_role_assignment', 'choose_group_role_assignment'].includes(message.action.type)
                                                ? (message.action.type === 'choose_role_assignment'
                                                    ? message.action.users.find((user) => String(user.id) === String(message.action.selectedUserId))?.displayName || 'Kullanıcı seçin'
                                                    : message.action.groups.find((group) => String(group.id) === String(message.action.selectedGroupId))?.name || 'Grup seçin')
                                                : message.action.user?.displayName || message.action.group?.name || message.action.userName || '—'}</div>
                                        {message.action.type === 'update_role_permission' && <div><b>Etkilenecek kullanıcı:</b> {message.action.affectedUsers}</div>}
                                        {message.action.type === 'update_group_permission' && <div><b>Etkilenecek kullanıcı:</b> {message.action.affectedUsers}</div>}
                                        {message.action.type === 'choose_permission_target' && message.action.targetType === 'role' && <div><b>Etkilenecek kullanıcı:</b> {message.action.users.filter((user) => user.roleId === Number(message.action.targetId)).length}</div>}
                                        {message.action.type === 'choose_permission_target' && message.action.targetType === 'group' && <div><b>Etkilenecek kullanıcı:</b> {message.action.groups.find((group) => String(group.id) === String(message.action.targetId))?.userIds?.length || 0}</div>}
                                        {message.action.type === 'assign_user_role' && <div><b>Mevcut rol:</b> {message.action.user.roleName || 'Belirtilmedi'}</div>}
                                        {message.action.type === 'choose_role_assignment' && <div><b>Atanacak rol:</b> {message.action.roles.find((role) => String(role.id) === String(message.action.selectedRoleId))?.name || 'Rol seçin'}</div>}
                                        {message.action.type === 'assign_user_role' && <div><b>Atanacak rol:</b> {message.action.role.name}</div>}
                                        {['update_user_permission', 'update_role_permission', 'update_group_permission', 'choose_permission_target'].includes(message.action.type) && <div><b>İzin:</b> {message.action.permissionName} · {message.action.isGranted ? 'verilecek' : 'alınacak'}</div>}
                                    </div>
                                    {message.action.type === 'create_user' && (
                                        <select aria-label="Yeni kullanıcı rolü" value={message.action.selectedRoleId} onChange={(event) => updateMessageAction(index, (current) => ({ ...current, selectedRoleId: event.target.value }))} style={{ width: '100%', marginTop: 9, padding: 7, border: '1px solid #cbd5e1', borderRadius: 6 }}>
                                            <option value="">Kullanıcı rolü seçin</option>{message.action.roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
                                        </select>
                                    )}
                                    {message.action.type === 'create_group' && (
                                        <select aria-label="Yeni gruba rol ata" value={message.action.selectedRoleId} onChange={(event) => updateMessageAction(index, (current) => ({ ...current, selectedRoleId: event.target.value }))} style={{ width: '100%', marginTop: 9, padding: 7, border: '1px solid #cbd5e1', borderRadius: 6 }}>
                                            <option value="">Gruba rol atama (isteğe bağlı)</option>{message.action.roles.filter((role) => !role.isSystemAdmin).map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
                                        </select>
                                    )}
                                    {message.action.type === 'choose_permission_target' && (
                                        <div style={{ display: 'grid', gap: 7, marginTop: 9 }}>
                                            <select aria-label="Yetki hedef türü" value={message.action.targetType} onChange={(event) => updateMessageAction(index, (current) => ({ ...current, targetType: event.target.value, targetId: '' }))} style={{ padding: 7, border: '1px solid #cbd5e1', borderRadius: 6 }}>
                                                <option value="user">Tek kullanıcı</option><option value="group">Kullanıcı grubu</option><option value="role">Rol grubu</option>
                                            </select>
                                            <select aria-label="Yetki hedefi" value={message.action.targetId} onChange={(event) => updateMessageAction(index, (current) => ({ ...current, targetId: event.target.value }))} style={{ padding: 7, border: '1px solid #cbd5e1', borderRadius: 6 }}>
                                                <option value="">Hedef seçin</option>
                                                {message.action.targetType === 'role'
                                                    ? message.action.roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)
                                                    : message.action.targetType === 'group'
                                                        ? message.action.groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)
                                                        : message.action.users.map((user) => <option key={user.id} value={user.id}>{user.displayName} ({user.userName})</option>)}
                                            </select>
                                        </div>
                                    )}
                                    {message.action.type === 'choose_role_assignment' && (
                                        <div style={{ display: 'grid', gap: 7, marginTop: 9 }}>
                                            <select aria-label="Rol atanacak kullanıcı" value={message.action.selectedUserId} onChange={(event) => updateMessageAction(index, (current) => ({ ...current, selectedUserId: event.target.value }))} style={{ padding: 7, border: '1px solid #cbd5e1', borderRadius: 6 }}>
                                                <option value="">Kullanıcı seçin</option>{message.action.users.map((user) => <option key={user.id} value={user.id}>{user.displayName} ({user.userName})</option>)}
                                            </select>
                                            <select aria-label="Atanacak rol" value={message.action.selectedRoleId} onChange={(event) => updateMessageAction(index, (current) => ({ ...current, selectedRoleId: event.target.value }))} style={{ padding: 7, border: '1px solid #cbd5e1', borderRadius: 6 }}>
                                                <option value="">Rol seçin</option>{message.action.roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
                                            </select>
                                        </div>
                                    )}
                                    {message.action.type === 'choose_group_role_assignment' && (
                                        <div style={{ display: 'grid', gap: 7, marginTop: 9 }}>
                                            <select aria-label="Rol atanacak grup" value={message.action.selectedGroupId} onChange={(event) => updateMessageAction(index, (current) => ({ ...current, selectedGroupId: event.target.value }))} style={{ padding: 7, border: '1px solid #cbd5e1', borderRadius: 6 }}>
                                                <option value="">Grup seçin</option>{message.action.groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
                                            </select>
                                            <select aria-label="Gruba atanacak rol" value={message.action.selectedRoleId} onChange={(event) => updateMessageAction(index, (current) => ({ ...current, selectedRoleId: event.target.value }))} style={{ padding: 7, border: '1px solid #cbd5e1', borderRadius: 6 }}>
                                                <option value="">Rol seçin</option>{message.action.roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
                                            </select>
                                        </div>
                                    )}
                                    {message.action.type === 'assign_user_role' && message.action.role.isSystemAdmin && <div style={{ marginTop: 8, padding: 8, borderRadius: 6, background: '#fef2f2', color: '#991b1b', fontSize: 11 }}>Bu rol kullanıcıya tüm sistem izinlerini verir.</div>}
                                    {message.action.type === 'choose_role_assignment' && message.action.roles.find((role) => String(role.id) === String(message.action.selectedRoleId))?.isSystemAdmin && <div style={{ marginTop: 8, padding: 8, borderRadius: 6, background: '#fef2f2', color: '#991b1b', fontSize: 11 }}>Bu rol kullanıcıya tüm sistem izinlerini verir.</div>}
                                    {['pending', 'error'].includes(message.action.status) && !['invalid_request'].includes(message.action.type) && (
                                        <div style={{ display: 'flex', gap: 7, marginTop: 10 }}>
                                            <button type="button" disabled={creatingMessageIndex !== null} onClick={() => confirmPermissionAction(index, message.action)} style={{ padding: '7px 10px', border: 0, borderRadius: 6, background: '#15803d', color: '#fff', fontSize: 12, fontWeight: 600, cursor: creatingMessageIndex !== null ? 'wait' : 'pointer' }}>{message.action.status === 'error' ? 'Tekrar dene' : 'Onayla ve uygula'}</button>
                                            <button type="button" disabled={creatingMessageIndex !== null} onClick={() => updateMessageAction(index, (current) => ({ ...current, status: 'cancelled', password: undefined }))} style={{ padding: '7px 10px', border: '1px solid #cbd5e1', borderRadius: 6, background: '#fff', color: '#334155', fontSize: 12, cursor: 'pointer' }}>Vazgeç</button>
                                        </div>
                                    )}
                                    {message.action.status === 'saving' && <div style={{ marginTop: 8, color: '#475569', fontSize: 12 }}>İşlem uygulanıyor…</div>}
                                    {message.action.status === 'completed' && <div style={{ marginTop: 8, color: '#166534', fontSize: 12 }}>İşlem tamamlandı. Yetkiler bir sonraki API isteğinde güncel değerleriyle denetlenir.</div>}
                                    {message.action.status === 'completed' && message.action.type === 'create_user' && <div style={{ marginTop: 5, color: '#475569', fontSize: 12 }}>Yeni kullanıcı: {message.action.userName}</div>}
                                    {message.action.status === 'cancelled' && <div style={{ marginTop: 8, color: '#64748b', fontSize: 12 }}>İşlem iptal edildi.</div>}
                                    {message.action.status === 'error' && <div role="alert" style={{ marginTop: 8, color: '#b91c1c', fontSize: 12 }}>{message.action.error}</div>}
                                </div>
                            )}
                        </div>
                    ))}
                    {sending && <div style={{ color: '#64748b', fontSize: 12, padding: 10 }}>Yanıt hazırlanıyor…</div>}
                    {apiError && <div role="alert" style={{ color: '#b91c1c', background: '#fef2f2', borderRadius: 8, padding: 10, marginTop: 10, fontSize: 12 }}>{apiError}</div>}
                </div>

                {guideEntry?.summary && (
                    <div style={{ padding: '8px 14px', borderTop: '1px solid #e2e8f0', color: '#64748b', fontSize: 11 }}>
                        Ekran bağlamı: {guideEntry.summary}
                    </div>
                )}
                <form onSubmit={(event) => { event.preventDefault(); sendMessage(); }} style={{ display: 'flex', gap: 8, padding: 12, borderTop: '1px solid #e2e8f0', background: '#fff' }}>
                    <textarea value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); sendMessage(); } }} rows={2} maxLength={2000} placeholder="Bu ekran hakkında sorun…" aria-label="Asistana soru yaz" style={{ flex: 1, resize: 'none', padding: 9, border: '1px solid #cbd5e1', borderRadius: 8, font: 'inherit', fontSize: 13 }} />
                    <button type="submit" disabled={(!configured && !localCommandAvailable) || !draft.trim() || sending} title={!configured && !localCommandAvailable ? 'Önce Gemini API anahtarını tanımlayın' : 'Gönder'} style={{ alignSelf: 'flex-end', padding: '9px 12px', border: 0, borderRadius: 7, background: (configured || localCommandAvailable) && draft.trim() && !sending ? '#2563eb' : '#94a3b8', color: '#fff', fontWeight: 600, cursor: (configured || localCommandAvailable) && draft.trim() && !sending ? 'pointer' : 'not-allowed' }}>➤</button>
                </form>
            </aside>
        </>
    );
}
