import { apiFetch } from '../apiClient';
import { useEffect, useMemo, useRef, useState } from 'react';
import userGuide from '../data/userGuide.json';

const API_URL = 'https://localhost:7027/api/aiassistant';
const WAREHOUSES_URL = 'https://localhost:7027/api/warehouses';
const ITEMS_URL = 'https://localhost:7027/api/items';
const MOVEMENTS_URL = 'https://localhost:7027/api/itemmovements';
const ADMIN_URL = 'https://localhost:7027/api/admin';
const FIXED_ASSETS_URL = 'https://localhost:7027/api/fixedassets';
const CUSTODIES_URL = 'https://localhost:7027/api/asset-custodies';
const CONTRACTS_URL = 'https://localhost:7027/api/sales-contracts';
const BILLINGS_URL = 'https://localhost:7027/api/progress-billings';
const AUDIT_LOGS_URL = 'https://localhost:7027/api/audit-logs?take=100';
const EXTERNAL_CONNECTIONS_URL = 'https://localhost:7027/api/externalconnections';

const SCREEN_COMMANDS = [
    { id: 'home', label: 'Ana Sayfa', aliases: ['ana ekran', 'ana sayfa', 'başa dön', 'basa don'] },
    { id: 'help', label: 'Kullanım Kılavuzu', aliases: ['kullanım kılavuzu', 'kullanim kilavuzu', 'yardım ekranı', 'yardim ekrani'] },
    { id: 'favorites', label: 'Sık Kullanılanlar', aliases: ['sık kullanılanlar', 'sik kullanilanlar', 'favoriler'] },
    { id: 'items', label: 'Malzeme Kartları', aliases: ['malzeme listesi', 'malzeme kartlari', 'malzemeler', 'stok kartlari'] },
    { id: 'warehouses', label: 'Depo Yönetimi', aliases: ['depo listesi', 'depo yonetimi', 'depo tanimlari', 'depolar'] },
    { id: 'stock-movements', label: 'Stok Hareketleri', aliases: ['stok hareketleri', 'hareket fisleri'] },
    { id: 'warehouse-transfer', label: 'Depo Transfer', aliases: ['depo transfer', 'transfer listesi'] },
    { id: 'asset-cards', label: 'Demirbaş Tanımları', aliases: ['demirbas listesi', 'demirbas tanimlari', 'demirbaslar'] },
    { id: 'custody', label: 'Zimmet İşlemleri', aliases: ['zimmet listesi', 'zimmet islemleri', 'zimmetler'] },
    { id: 'contracts', label: 'Sözleşme & Birim Fiyat Tanımları', aliases: ['sozlesme listesi', 'sozlesme tanimlari', 'birim fiyat listesi'] },
    { id: 'progress-billing', label: 'Hakediş & Satış İşlemleri', aliases: ['hakedis listesi', 'hakedis islemleri', 'hakedisler'] },
    { id: 'user-admin', label: 'Kullanıcı ve Yetki Yönetimi', aliases: ['kullanici yetki ekrani', 'kullanici yonetimi', 'kullanici listesi', 'kullanicilar', 'rol izinleri', 'rol listesi', 'roller', 'yetki grubu listesi', 'kullanici gruplari', 'gruplar'] },
    { id: 'account-security', label: 'Hesap Güvenliği', aliases: ['hesap guvenligi', 'parola degistirme', 'authenticator ayarlari', 'iki faktorlu dogrulama'] },
    { id: 'appearance-settings', label: 'Görünüm ve Kişiselleştirme', aliases: ['gorunum ayarlari', 'tema ayarlari', 'renk semasi', 'arayuz kisellestirme'] },
    { id: 'audit-logs', label: 'İşlem Geçmişi', aliases: ['işlem geçmişi', 'islem gecmisi', 'işlem kayıtları', 'islem kayitlari', 'denetim kayıtları', 'denetim kayitlari', 'son işlemler', 'son islemler', 'son kayıt', 'son kayit'] },
    { id: 'excel-import', label: 'Excel / Toplu Veri Aktarımı', aliases: ['excel aktarim', 'toplu veri aktarimi', 'excel içe aktarım', 'excel ice aktarim'] },
    { id: 'integration-params', label: 'ERP / API Bağlantı Tanımları', aliases: ['dış bağlantı tanımları', 'dis baglanti tanimlari', 'erp bağlantıları', 'erp baglantilari', 'api bağlantıları', 'api baglantilari'] },
    { id: 'shortcuts', label: 'Kısayol Ayarları', aliases: ['kısayol ayarları', 'kisayol ayarlari', 'klavye kısayolları', 'klavye kisayollari'] },
    { id: 'startup-setting', label: 'Açılış Sayfası Ayarı', aliases: ['açılış sayfası ayarı', 'acilis sayfasi ayari', 'başlangıç sayfası', 'baslangic sayfasi'] },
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
    'progress-billing': 'progress-billings.read', 'user-admin': 'users.manage', 'audit-logs': 'audit-logs.read',
    'integration-params': 'integrations.read', 'shortcuts': 'settings.read', 'startup-setting': 'settings.read',
};

const LOCAL_DATASETS = {
    warehouses: { title: 'Depolar', url: 'https://localhost:7027/api/warehouses', permission: 'warehouses.read', reportPermission: 'warehouses.report', fields: [['code', 'Kod'], ['name', 'Ad'], ['location', 'Konum'], ['isActive', 'Durum']], groupBy: 'name', value: 'count' },
    items: { title: 'Malzemeler', url: ITEMS_URL, permission: 'items.read', reportPermission: 'items.report', fields: [['code', 'Kod'], ['name', 'Ad'], ['unit', 'Birim'], ['category', 'Kategori'], ['totalStock', 'Toplam stok']], groupBy: 'category', value: 'totalStock' },
    'stock-movements': { title: 'Stok hareketleri', url: MOVEMENTS_URL, permission: 'stock-movements.read', reportPermission: 'stock-movements.report', fields: [['documentNo', 'Belge'], ['movementDate', 'Tarih'], ['movementType', 'Tür'], ['itemCode', 'Malzeme kodu'], ['itemName', 'Malzeme'], ['warehouseName', 'Depo'], ['quantity', 'Miktar'], ['totalAmount', 'Tutar']], groupBy: 'movementType', value: 'totalAmount' },
    'warehouse-transfer': { title: 'Depo transferleri', url: `${MOVEMENTS_URL}/transfers`, permission: 'warehouse-transfers.read', reportPermission: 'warehouse-transfers.report', fields: [['documentNo', 'Belge'], ['movementDate', 'Tarih'], ['fromWarehouseName', 'Kaynak'], ['toWarehouseName', 'Hedef'], ['itemCode', 'Malzeme kodu'], ['quantity', 'Miktar']], groupBy: 'toWarehouseName', value: 'quantity' },
    'asset-cards': { title: 'Demirbaşlar', url: 'https://localhost:7027/api/fixedassets', permission: 'fixed-assets.read', reportPermission: 'fixed-assets.report', fields: [['code', 'Kod'], ['name', 'Ad'], ['category', 'Kategori'], ['brand', 'Marka'], ['purchaseCost', 'Alış bedeli'], ['custodyStatus', 'Durum']], groupBy: 'category', value: 'purchaseCost' },
    custody: { title: 'Zimmet kayıtları', url: 'https://localhost:7027/api/asset-custodies', permission: 'asset-custodies.read', reportPermission: 'asset-custodies.report', fields: [['assetCode', 'Demirbaş kodu'], ['assetName', 'Demirbaş'], ['recipientName', 'Teslim alan'], ['department', 'Birim'], ['assignedAt', 'Zimmet tarihi'], ['returnedAt', 'İade tarihi']], groupBy: 'department', value: 'count' },
    contracts: { title: 'Sözleşmeler', url: 'https://localhost:7027/api/sales-contracts', permission: 'contracts.read', reportPermission: 'contracts.report', fields: [['number', 'Sözleşme no'], ['name', 'Ad'], ['customerName', 'Müşteri'], ['startDate', 'Başlangıç'], ['endDate', 'Bitiş'], ['currencyCode', 'Para birimi']], groupBy: 'customerName', value: 'count' },
    'progress-billing': { title: 'Hakedişler', url: 'https://localhost:7027/api/progress-billings', permission: 'progress-billings.read', reportPermission: 'progress-billings.report', fields: [['documentNo', 'Belge no'], ['contractNumber', 'Sözleşme'], ['customerName', 'Müşteri'], ['documentDate', 'Tarih'], ['status', 'Durum'], ['totalAmount', 'Toplam']], groupBy: 'customerName', value: 'totalAmount' },
    'integration-params': { title: 'Dış bağlantılar', url: 'https://localhost:7027/api/externalconnections', permission: 'integrations.read', reportPermission: 'integrations.report', fields: [['name', 'Ad'], ['type', 'Tür'], ['isActive', 'Durum']], groupBy: 'type', value: 'count' },
    'user-admin': { title: 'Kullanıcılar', url: `${ADMIN_URL}/users`, permission: 'users.manage', fields: [['userName', 'Kullanıcı'], ['displayName', 'Ad'], ['roleName', 'Rol'], ['isActive', 'Durum']], groupBy: 'roleName', value: 'count' },
    'user-roles': { title: 'Roller', url: `${ADMIN_URL}/roles`, permission: 'users.manage', fields: [['name', 'Rol'], ['isSystemAdmin', 'Sistem yöneticisi'], ['permissionCodes', 'İzinler']], groupBy: 'name', value: 'count' },
    'user-groups': { title: 'Kullanıcı grupları', url: `${ADMIN_URL}/groups`, permission: 'users.manage', fields: [['name', 'Grup'], ['roleName', 'Rol']], groupBy: 'roleName', value: 'count' },
    'audit-logs': { title: 'İşlem geçmişi', url: AUDIT_LOGS_URL, permission: 'audit-logs.read', fields: [['changedAtUtc', 'Tarih'], ['changedByUserName', 'Kullanıcı'], ['action', 'İşlem'], ['entityName', 'Kayıt türü'], ['entityId', 'Kayıt kimliği'], ['changedFieldsJson', 'Değişen alanlar'], ['oldValuesJson', 'Önceki değerler'], ['newValuesJson', 'Yeni değerler']], groupBy: 'changedByUserName', value: 'count' },
};

const findLocalDataQuery = (value) => {
    const normalized = normalizeTurkish(value);
    const auditQuestion = /\b(son\s+(?:kayit|islem)|kim\s+(?:ekledi|degistirdi|pasif\s+etti|sildi)|hangi\s+alan)\b/u.test(normalized);
    if (!/\b(liste|listele|listesi|goster|getir|goruntule|rapor|pivot|toplam|kac)\b/u.test(normalized) && !auditQuestion) return null;
    const target = SCREEN_COMMANDS
        .flatMap((screen) => screen.aliases.map((alias) => ({ screen, alias: normalizeTurkish(alias) })))
        .filter(({ screen, alias }) => LOCAL_DATASETS[screen.id] && normalized.includes(alias))
        .sort((left, right) => right.alias.length - left.alias.length)[0]?.screen;
    if (!target) return null;
    const datasetKey = target.id === 'user-admin'
        ? /\b(grup|gruplar|grubu|gruplari)\b/u.test(normalized) ? 'user-groups'
            : /\b(rol|roller|rolu|rolleri)\b/u.test(normalized) ? 'user-roles'
                : 'user-admin'
        : target.id;
    return { screen: target, dataset: LOCAL_DATASETS[datasetKey], report: /\b(rapor|pivot|toplam|kac)\b/u.test(normalized) };
};

const buildLocalReport = (rows, dataset, isReport) => {
    if (!isReport) return { columns: dataset.fields, rows: rows.slice(0, 12), summary: `${dataset.title}: ${rows.length} kayıt bulundu; ilk ${Math.min(rows.length, 12)} kayıt gösteriliyor.` };
    const buckets = new Map();
    for (const row of rows) {
        const key = String(row?.[dataset.groupBy] ?? 'Belirtilmemiş');
        const bucket = buckets.get(key) || { name: key, count: 0, total: 0 };
        bucket.count += 1;
        const amount = dataset.value === 'count' ? 0 : Number(row?.[dataset.value] ?? 0);
        bucket.total += Number.isFinite(amount) ? amount : 0;
        buckets.set(key, bucket);
    }
    const reportRows = [...buckets.values()].sort((left, right) => right.total - left.total || right.count - left.count).slice(0, 20);
    const columns = [['name', 'Grup'], ['count', 'Kayıt sayısı'], ...(dataset.value === 'count' ? [] : [['total', 'Toplam']])];
    return { columns, rows: reportRows, summary: `${dataset.title} için ${dataset.groupBy} alanına göre ${reportRows.length} grup hesaplandı.` };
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

const parseUserStatusCommand = (value) => {
    const normalized = normalizeTurkish(value);
    const isCommand = /\bkullanic\w*\b/u.test(normalized) && /\b(pasif|aktif|kapat|etkinlestir)\b/u.test(normalized);
    if (!isCommand) return { isCommand: false, action: null };
    const match = value.match(/([\p{L}\p{N}._-]+)\s+kullanıcı(?:s(?:ı|i)(?:n(?:ı|i))?)?\s+(pasif\s+(?:et|yap)|pasife\s+al|aktif\s+(?:et|yap)|etkinleştir)/iu);
    if (!match) return { isCommand: true, action: null };
    return { isCommand: true, action: { type: 'update_user_status', userName: match[1].trim(), isActive: /\baktif\b|etkinleştir/iu.test(match[2]), status: 'pending' } };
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

const parseWarehouseUpdateCommand = (value) => {
    const normalized = normalizeTurkish(value);
    const hasWarehouse = /\bdepo\p{L}*/u.test(normalized);
    const hasUpdateIntent = /\b(olsun|yap|degistir|duzenle|duzelt|guncelle|yenile|pasif|aktif)\b/u.test(normalized);
    if (!hasWarehouse || !hasUpdateIntent) return { isCommand: false, action: null };

    const statusMatch = value.match(/([\p{L}\p{N}][\p{L}\p{N}._/-]*)\s+kod(?:lu|u)\s+depo\p{L}*.*?\b(pasif\s+(?:et|yap|hale\s+getir)|pasife\s+al|aktif\s+(?:et|yap|hale\s+getir)|etkinleştir)\b/iu);
    if (statusMatch) {
        return { isCommand: true, action: { type: 'update_warehouse', code: statusMatch[1].trim(), name: null, isActive: /\baktif\b|etkinleştir/iu.test(statusMatch[2]), status: 'pending' } };
    }

    const patterns = [
        /([\p{L}\p{N}][\p{L}\p{N}._/-]*)\s+(?:kod(?:lu|u)\s+)?depo(?:su)?(?:nun)?\s+(?:tan(?:ı|i)m(?:ı|i)(?:n(?:ı|i))?\s+)?(?:ad(?:ı|i)\s+)?(.+?)\s+(?:olsun|yap|olarak\s+de(?:ğ|g)iştir|olarak\s+güncelle|olarak\s+duzenle|olarak\s+duzelt)[.!?]*$/iu,
        /([\p{L}\p{N}][\p{L}\p{N}._/-]*)\s+(?:kod(?:lu|u)\s+)?depo(?:su)?(?:nun)?\s+(?:tan(?:ı|i)m(?:ı|i)(?:n(?:ı|i))?\s+)?(?:ad(?:ı|i)\s+)?(?:de(?:ğ|g)iştir|güncelle|duzenle|düzelt)\s+(?:olarak\s+)?(.+?)[.!?]*$/iu,
    ];
    const match = patterns.map((pattern) => value.match(pattern)).find(Boolean);
    if (!match) return { isCommand: true, action: null };

    const code = match[1].trim();
    const name = match[2].trim();
    if (!code || !name || code.length > 50 || name.length > 120) return { isCommand: true, action: null };
    return { isCommand: true, action: { type: 'update_warehouse', code, name, isActive: null, status: 'pending' } };
};

const parseRecordUpdateCommand = (value) => {
    const normalized = normalizeTurkish(value);
    const target = [
        { entityType: 'transfer', aliases: ['depo transfer', 'transfer'] },
        { entityType: 'movement', aliases: ['stok hareket', 'hareket fişi'] },
        { entityType: 'billing', aliases: ['hakedis'] },
        { entityType: 'item', aliases: ['malzeme'] },
        { entityType: 'asset', aliases: ['demirbas'] },
        { entityType: 'contract', aliases: ['sozlesme'] },
        { entityType: 'integration', aliases: ['baglanti', 'entegrasyon profili'] },
    ].find((candidate) => candidate.aliases.some((alias) => normalized.includes(alias)));
    if (!target) return { isCommand: false, action: null };

    const codeMatch = value.match(/([\p{L}\p{N}][\p{L}\p{N}._/-]*)\s+(?:kod(?:lu|u)|numar(?:alı|ali)|no(?:lu|lu))\s+/iu);
    const updateIntent = /\b(olsun|yap|degistir|duzenle|guncelle|yenile|pasif|aktif)\b/u.test(normalized);
    if (!updateIntent) return { isCommand: false, action: null };
    if (!codeMatch) return { isCommand: true, action: null };

    let field = null;
    let fieldLabel = '';
    let newValue = null;
    const statusMatch = normalized.match(/\b(pasif\s+(?:et|yap|hale\s+getir)|pasife\s+al|aktif\s+(?:et|yap|hale\s+getir)|etkinlestir)\b/u);
    if (statusMatch) {
        field = 'isActive';
        fieldLabel = 'Durum';
        newValue = /\baktif\b|etkinlestir/u.test(statusMatch[1]);
    } else {
        const fields = [
            { key: 'name', label: 'Ad', pattern: /\b(?:adı(?:nı)?|adını|ismi(?:ni)?)\s+(.+?)\s+(?:olsun|yap|olarak\s+de(?:ğ|g)iştir|olarak\s+güncelle|olarak\s+duzenle)[.!?]*$/iu },
            { key: 'category', label: 'Kategori', pattern: /\bkategori(?:si(?:ni)?)?\s+(.+?)\s+(?:olsun|yap|olarak\s+de(?:ğ|g)iştir|olarak\s+güncelle|olarak\s+duzenle)[.!?]*$/iu },
            { key: 'unit', label: 'Birim', pattern: /\bbirim(?:i(?:ni)?)?\s+(.+?)\s+(?:olsun|yap|olarak\s+de(?:ğ|g)iştir|olarak\s+güncelle|olarak\s+duzenle)[.!?]*$/iu },
            { key: 'customerName', label: 'Müşteri', pattern: /\bmüşteri(?:si(?:ni)?)?\s+(.+?)\s+(?:olsun|yap|olarak\s+de(?:ğ|g)iştir|olarak\s+güncelle|olarak\s+duzenle)[.!?]*$/iu },
            { key: 'quantity', label: 'Miktar', pattern: /\bmiktar(?:ı|ını)?\s+(\d+(?:[.,]\d+)?)\s*(?:olsun|yap)?[.!?]*$/iu },
            { key: 'unitPrice', label: 'Birim fiyat', pattern: /\bbirim\s+fiyat(?:ı|ını)?\s+(\d+(?:[.,]\d+)?)\s*(?:olsun|yap)?[.!?]*$/iu },
            { key: 'description', label: 'Açıklama', pattern: /\baçıklama(?:sı|sını)?\s+(.+?)\s+(?:olsun|yap|olarak\s+de(?:ğ|g)iştir|olarak\s+güncelle|olarak\s+duzenle)[.!?]*$/iu },
            { key: 'note', label: 'Not', pattern: /\bnot(?:u(?:nu)?)?\s+(.+?)\s+(?:olsun|yap|olarak\s+de(?:ğ|g)iştir|olarak\s+güncelle|olarak\s+duzenle)[.!?]*$/iu },
            { key: 'brand', label: 'Marka', pattern: /\bmarka(?:sı(?:nı)?)?\s+(.+?)\s+(?:olsun|yap|olarak\s+de(?:ğ|g)iştir|olarak\s+güncelle|olarak\s+duzenle)[.!?]*$/iu },
            { key: 'model', label: 'Model', pattern: /\bmodel(?:i(?:ni)?)?\s+(.+?)\s+(?:olsun|yap|olarak\s+de(?:ğ|g)iştir|olarak\s+güncelle|olarak\s+duzenle)[.!?]*$/iu },
            { key: 'minimumStockLevel', label: 'Minimum stok', pattern: /\bminimum\s+stok(?:\s+seviyesi)?\s+(\d+(?:[.,]\d+)?)\s*(?:olsun|yap)?[.!?]*$/iu },
        ];
        const match = fields.map((item) => ({ item, result: value.match(item.pattern) })).find((entry) => entry.result);
        if (match) {
            field = match.item.key;
            fieldLabel = match.item.label;
            newValue = match.result[1].trim();
            if (['minimumStockLevel', 'quantity', 'unitPrice'].includes(field)) newValue = Number(newValue.replace(',', '.'));
        }
    }

    if (!field || newValue === null || newValue === '' || (['minimumStockLevel', 'quantity', 'unitPrice'].includes(field) && (!Number.isFinite(newValue) || newValue < 0)) || (field === 'quantity' && newValue === 0))
        return { isCommand: true, action: null };
    return { isCommand: true, action: { type: 'update_record', entityType: target.entityType, code: codeMatch[1].trim(), field, fieldLabel, newValue, status: 'pending' } };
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

const parseMovementCommand = (value) => {
    const normalized = normalizeTurkish(value);
    const movementType = /\b(cikis|cikisi|cikis\s+hareketi)\b/u.test(normalized) ? 2
        : /\b(giris|girisi|giris\s+hareketi)\b/u.test(normalized) ? 1 : 0;
    const isCommand = movementType !== 0 && /\bstok\b/u.test(normalized) && /\bdepo\w*\b/u.test(normalized);
    if (!isCommand) return { isCommand: false, action: null };
    const targetFirst = value.match(/(.+?)\s+deposuna\s+([\p{L}\p{N}._/-]+)\s+kod(?:u|lu)\s+malzeme(?:den|sinden)?\s+(\d+(?:[.,]\d+)?)\s+(?:adet|kg|gr|g|lt|l|mt|m|kutu|paket)?/iu);
    const itemFirst = value.match(/([\p{L}\p{N}._/-]+)\s+kod(?:u|lu)\s+malzeme(?:den|sinden)?\s+(\d+(?:[.,]\d+)?)\s+(?:adet|kg|gr|g|lt|l|mt|m|kutu|paket)?\s+(.+?)\s+deposuna\b/iu);
    const match = targetFirst || itemFirst;
    if (!match) return { isCommand: true, action: null };
    const itemCode = targetFirst ? match[2].trim() : match[1].trim();
    const quantity = Number((targetFirst ? match[3] : match[2]).replace(',', '.'));
    const warehouse = (targetFirst ? match[1] : match[3]).trim();
    if (!itemCode || !warehouse || !Number.isFinite(quantity) || quantity <= 0) return { isCommand: true, action: null };
    return { isCommand: true, action: { type: 'create_movement', itemCode, warehouse, quantity, movementType, status: 'pending' } };
};

const parseAssetCreationCommand = (value) => {
    const normalized = normalizeTurkish(value);
    const isCommand = /\bdemirbas\w*\b/u.test(normalized) && /\b(olustur|ekle|tanimla|ac|kaydet)\b/u.test(normalized);
    if (!isCommand) return { isCommand: false, action: null };
    const match = value.match(/([\p{L}\p{N}._/-]+)\s+kod(?:u|lu)(?:\s+ile)?\s+(.+?)\s+demirbaş(?:ını|ı|ini|i|ını)?\s+(?:kartını\s+)?(?:oluştur|olustur|ekle|tanımla|tanimla|aç|ac|kaydet)\b/iu);
    if (!match) return { isCommand: true, action: null };
    const category = value.match(/\bkategori(?:si)?\s+(.+?)(?:\s+(?:marka|model|seri|alış|alis|açıklama|aciklama|alış\s+bedeli|demirbaş|demirbas|oluştur|olustur)\b|$)/iu)?.[1]?.trim() || 'Genel';
    const purchaseCostText = value.match(/\b(?:alış|alis)\s+bedeli\s+(\d+(?:[.,]\d+)?)/iu)?.[1];
    const purchaseDateText = value.match(/\b(?:alış|alis)\s+tarihi\s+(\d{4}-\d{2}-\d{2})/iu)?.[1];
    const name = match[2].trim().replace(/\s+(?:kategori(?:si)?|marka|model|seri(?:\s+no)?|açıklama|aciklama|alış\s+bedeli|alis\s+bedeli).*$/iu, '').trim();
    const purchaseCost = purchaseCostText ? Number(purchaseCostText.replace(',', '.')) : null;
    if (!name || !match[1] || !Number.isFinite(purchaseCost ?? 0) || category.length > 80) return { isCommand: true, action: null };
    return { isCommand: true, action: {
        type: 'create_asset', code: match[1].trim(), name, category,
        brand: value.match(/\bmarka\s+(.+?)(?:\s+(?:model|seri|açıklama|aciklama|alış|alis|demirbaş|demirbas|oluştur|olustur)\b|$)/iu)?.[1]?.trim() || null,
        model: value.match(/\bmodel\s+(.+?)(?:\s+(?:seri|açıklama|aciklama|alış|alis|demirbaş|demirbas|oluştur|olustur)\b|$)/iu)?.[1]?.trim() || null,
        serialNumber: value.match(/\bseri(?:\s+no)?\s+([\p{L}\p{N}._/-]+)/iu)?.[1] || null,
        description: value.match(/\b(?:açıklama|aciklama)\s+(.+?)(?:\s+(?:alış|alis|oluştur|olustur)\b|$)/iu)?.[1]?.trim() || null,
        purchaseCost,
        purchaseDate: purchaseDateText || null,
        status: 'pending',
    } };
};

const parseCustodyCommand = (value) => {
    const normalized = normalizeTurkish(value);
    const returnMatch = value.match(/([\p{L}\p{N}._/-]+)\s+kod(?:u|lu)\s+demirbaş\w*\s+iade\s+al/iu);
    if (returnMatch) return { isCommand: true, action: { type: 'return_custody', assetCode: returnMatch[1], returnNote: null, status: 'pending' } };
    const isAssign = /\bzimmetle|\bzimmet\s+ver|\bzimmetle\b/u.test(normalized);
    if (!isAssign || !/\bdemirbas\w*\b/u.test(normalized)) return { isCommand: false, action: null };
    const assignMatch = value.match(/([\p{L}\p{N}._/-]+)\s+kod(?:u|lu)\s+demirbaş\w*\s+(.+?)(?:['’](?:a|e|ya|ye)|\s+kişisine|\s+kişiye)\s+zimmet(?:le|\s+ver)/iu);
    if (!assignMatch) return { isCommand: true, action: null };
    const department = value.match(/\bbirim\s+(.+?)(?:\s+(?:not|açıklama|aciklama)\b|$)/iu)?.[1]?.trim() || null;
    const assignmentNote = value.match(/\b(?:not|açıklama|aciklama)\s+(.+)$/iu)?.[1]?.trim() || null;
    return { isCommand: true, action: { type: 'assign_custody', assetCode: assignMatch[1].trim(), recipientName: assignMatch[2].trim(), department, assignmentNote, status: 'pending' } };
};

const parseContractCreationCommand = (value) => {
    const normalized = normalizeTurkish(value);
    const isCommand = /\bsozlesme\w*\b/u.test(normalized) && /\b(olustur|ekle|ac|kaydet)\b/u.test(normalized);
    if (!isCommand) return { isCommand: false, action: null };
    const number = value.match(/([\p{L}\p{N}._/-]+)\s+numaralı\s+sözleşme(?:yi)?\s+(?:oluştur|olustur|aç|ac)\b/iu)?.[1];
    const name = value.match(/\b(?:adı|adı)\s+(.+?)(?=\s*[,;]\s*(?:müşteri|musteri)|\s+müşteri(?:si)?\s|\s+başlangıç\s|$)/iu)?.[1]?.trim();
    const customerName = value.match(/\bmüşteri(?:si)?\s+(.+?)(?=\s*[,;]\s*(?:başlangıç|para)|\s+başlangıç\s|$)/iu)?.[1]?.trim();
    const startDate = value.match(/\bbaşlangıç(?:\s+tarihi)?\s+(\d{4}-\d{2}-\d{2})/iu)?.[1];
    const endDate = value.match(/\bbitiş(?:\s+tarihi)?\s+(\d{4}-\d{2}-\d{2})/iu)?.[1] || null;
    const currencyCode = value.match(/\b(?:para\s+birimi|döviz)\s+([A-Za-z]{3})\b/iu)?.[1]?.toUpperCase() || 'TRY';
    const priceCode = value.match(/\b(?:birim\s+)?fiyat\s+kodu\s+([\p{L}\p{N}._/-]+)/iu)?.[1];
    const priceDescription = value.match(/\b(?:fiyat\s+)?açıklama(?:sı)?\s+(.+?)(?=\s*[,;]\s*(?:birim|fiyat)|\s+birim\s|$)/iu)?.[1]?.trim();
    const unit = value.match(/\bbirim\s+([\p{L}]+)(?=\s+(?:fiyat|bedel)\b)/iu)?.[1] || 'Adet';
    const unitPriceText = value.match(/\b(?:birim\s+)?fiyat(?:ı)?\s+(\d+(?:[.,]\d+)?)/iu)?.[1];
    if (!number || !name || !customerName || !startDate || !priceCode || !priceDescription || !unitPriceText)
        return { isCommand: true, action: null };
    return { isCommand: true, action: {
        type: 'create_contract', number, name, customerName, startDate, endDate, currencyCode,
        unitPrices: [{ code: priceCode, description: priceDescription, unit, unitPrice: Number(unitPriceText.replace(',', '.')) }],
        status: 'pending',
    } };
};

const parseBillingCommand = (value) => {
    const normalized = normalizeTurkish(value);
    const isBillingCommand = /\bhakedis\w*\b/u.test(normalized) && /\b(olustur|ekle|onayla|onay|kaydet)\b/u.test(normalized);
    if (!isBillingCommand) return { isCommand: false, action: null };
    const documentNo = value.match(/([\p{L}\p{N}._/-]+)\s+numaralı\s+hakediş\w*\s+(?:oluştur|olustur|onayla|onay)\b/iu)?.[1] ||
        value.match(/hakediş\s+([\p{L}\p{N}._/-]+)\s+(?:oluştur|olustur|onayla|onay)\b/iu)?.[1];
    if (!documentNo) return { isCommand: true, action: null };
    if (/\b(onayla|onay)\b/u.test(normalized)) return { isCommand: true, action: { type: 'approve_billing', documentNo, status: 'pending' } };
    const contractNumber = value.match(/\bsözleşme\s+([\p{L}\p{N}._/-]+)/iu)?.[1];
    const period = value.match(/\bdönem\s+(\d{4}-\d{2}-\d{2})\s*(?:-|–|ile|\/|\bile\b)\s*(\d{4}-\d{2}-\d{2})/iu);
    const priceCode = value.match(/\bfiyat\s+(?:kodu\s+)?([\p{L}\p{N}._/-]+)/iu)?.[1];
    const quantityText = value.match(/\bmiktar\s+(\d+(?:[.,]\d+)?)/iu)?.[1];
    if (!contractNumber || !period || !priceCode || !quantityText) return { isCommand: true, action: null };
    return { isCommand: true, action: {
        type: 'create_billing', documentNo, contractNumber, periodStart: period[1], periodEnd: period[2],
        documentDate: period[2], priceCode, quantity: Number(quantityText.replace(',', '.')), status: 'pending',
    } };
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
    const localCommandAvailable = Boolean(findLocalDataQuery(draft) || findNavigationCommand(draft, permissions) || parseUserStatusCommand(draft).isCommand || parseWarehouseUpdateCommand(draft).isCommand || parseRecordUpdateCommand(draft).isCommand || parseWarehouseCreationCommand(draft).isCommand || parseItemCreationCommand(draft).isCommand || parseTransferCommand(draft).isCommand || parseMovementCommand(draft).isCommand || parseAssetCreationCommand(draft).isCommand || parseCustodyCommand(draft).isCommand || parseContractCreationCommand(draft).isCommand || parseBillingCommand(draft).isCommand || (isUserPermissionCommand(draft) && permissions.includes('users.manage')));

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

        const userStatusCommand = parseUserStatusCommand(question);
        if (userStatusCommand.isCommand) {
            const userMessage = { role: 'user', content: question };
            setDraft('');
            setNavigationNotice(null);
            setErrorState({ screenId, message: '' });
            if (!permissions.includes('users.manage')) {
                setConversation({ screenId, messages: [...messages, userMessage, { role: 'assistant', content: 'Kullanıcı hesabını değiştirmek için kullanıcı yönetimi yetkisi gerekiyor. İstek Gemini’ye gönderilmedi.' }] });
                return;
            }
            if (!userStatusCommand.action) {
                setConversation({ screenId, messages: [...messages, userMessage, { role: 'assistant', content: 'Kullanıcı adını ve hedef durumu eşleştiremedim. Örnek: “mdurmus kullanıcısını pasif et”. İstek Gemini’ye gönderilmedi.' }] });
                return;
            }
            try {
                const response = await apiFetch(`${ADMIN_URL}/users`);
                if (!response.ok) throw new Error('Kullanıcı listesi alınamadı.');
                const users = await response.json();
                const matches = users.filter((user) => normalizeTurkish(user.userName || '') === normalizeTurkish(userStatusCommand.action.userName));
                const assistantMessage = matches.length !== 1
                    ? { role: 'assistant', content: matches.length ? 'Kullanıcı adı birden fazla kayıtla eşleşti.' : `“${userStatusCommand.action.userName}” kullanıcısı bulunamadı.` }
                    : matches[0].isSystemAdmin && !userStatusCommand.action.isActive
                        ? { role: 'assistant', content: 'Sistem Yöneticisi hesabı pasif edilemez.' }
                        : { role: 'assistant', content: 'Kullanıcı durumu değişiklik taslağı hazır. Onaylamadan hesap durumu değişmez.', action: { ...userStatusCommand.action, userId: matches[0].id, displayName: matches[0].displayName, currentIsActive: matches[0].isActive, roleId: matches[0].roleId } };
                setConversation({ screenId, messages: [...messages, userMessage, assistantMessage] });
            } catch (error) {
                setConversation({ screenId, messages: [...messages, userMessage, { role: 'assistant', content: error.message }] });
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

        const recordUpdateCommand = parseRecordUpdateCommand(question);
        if (recordUpdateCommand.isCommand) {
            const action = recordUpdateCommand.action;
            const configurations = {
                movement: { url: MOVEMENTS_URL, title: 'Stok hareketi', permission: 'stock-movements', fields: ['quantity', 'unitPrice', 'description'] },
                transfer: { url: `${MOVEMENTS_URL}/transfers`, title: 'Depo transferi', permission: 'warehouse-transfers', fields: ['quantity', 'unitPrice', 'description'] },
                billing: { url: BILLINGS_URL, title: 'Hakediş', permission: 'progress-billings', fields: ['note'] },
                item: { url: ITEMS_URL, title: 'Malzeme', permission: 'items', fields: ['name', 'category', 'unit', 'minimumStockLevel', 'isActive'] },
                asset: { url: FIXED_ASSETS_URL, title: 'Demirbaş', permission: 'fixed-assets', fields: ['name', 'category', 'brand', 'model', 'isActive'] },
                contract: { url: CONTRACTS_URL, title: 'Sözleşme', permission: 'contracts', fields: ['name', 'customerName', 'isActive'] },
                integration: { url: EXTERNAL_CONNECTIONS_URL, title: 'Dış bağlantı', permission: 'integrations', updatePermission: 'integrations.update', fields: ['name', 'isActive'] },
            };
            const config = action ? configurations[action.entityType] : null;
            const userMessage = { role: 'user', content: question };
            setDraft('');
            setNavigationNotice(null);
            setErrorState({ screenId, message: '' });
            if (!action || !config) {
                setConversation({ screenId, messages: [...messages, userMessage, { role: 'assistant', content: 'Kayıt türü, kodu veya değiştirilecek alanı eşleştiremedim. Örnek: “MLZ-01 kodlu malzemenin adı Çimento olsun” ya da “DM-01 kodlu demirbaşı pasif et”. Komut Gemini’ye gönderilmedi.' }] });
                return;
            }
            if (!permissions.includes(`${config.permission}.read`) || !permissions.includes(config.updatePermission || `${config.permission}.update`)) {
                setConversation({ screenId, messages: [...messages, userMessage, { role: 'assistant', content: `${config.title} düzenlemek için görüntüleme ve düzenleme yetkileri gerekiyor. İstek Gemini’ye gönderilmedi.` }] });
                return;
            }
            if (!config.fields.includes(action.field)) {
                setConversation({ screenId, messages: [...messages, userMessage, { role: 'assistant', content: `Bu kayıt türünde “${action.fieldLabel}” alanı AI üzerinden değiştirilmiyor. İstek Gemini’ye gönderilmedi.` }] });
                return;
            }
            try {
                const response = await apiFetch(config.url);
                if (!response.ok) throw new Error(`${config.title} listesi alınamadı.`);
                const rows = await response.json();
                const identifier = ['contract', 'transfer', 'movement', 'billing'].includes(recordUpdateCommand.action.entityType)
                    ? recordUpdateCommand.action.entityType === 'contract' ? 'number' : 'documentNo'
                    : recordUpdateCommand.action.entityType === 'integration' ? 'id'
                    : 'code';
                const matches = rows.filter((row) => normalizeTurkish(String(row[identifier] || '').trim()) === normalizeTurkish(action.code));
                const assistantMessage = matches.length !== 1
                    ? { role: 'assistant', content: matches.length ? `“${action.code}” koduyla birden fazla ${config.title.toLocaleLowerCase('tr-TR')} bulundu; değişiklik yapılmadı.` : `“${action.code}” kodlu ${config.title.toLocaleLowerCase('tr-TR')} bulunamadı; değişiklik yapılmadı.` }
                    : { role: 'assistant', content: `${config.title} değişiklik taslağı hazır. Eski ve yeni değeri kontrol edip onayla; komut Gemini’ye gönderilmedi.`, action: { ...action, recordId: matches[0].id ?? matches[0].documentNo, currentValue: matches[0][action.field] } };
                setConversation({ screenId, messages: [...messages, userMessage, assistantMessage] });
            } catch (error) {
                setConversation({ screenId, messages: [...messages, userMessage, { role: 'assistant', content: error.message }] });
            }
            return;
        }

        const dataQuery = findLocalDataQuery(question);
        if (dataQuery) {
            const userMessage = { role: 'user', content: question };
            setDraft('');
            setNavigationNotice(null);
            setErrorState({ screenId, message: '' });
            if (!permissions.includes(dataQuery.dataset.permission)) {
                setConversation({ screenId, messages: [...messages, userMessage, { role: 'assistant', content: `${dataQuery.dataset.title} verisini sorgulama izniniz yok. İstek Gemini’ye gönderilmedi.` }] });
                return;
            }
            if (dataQuery.report && dataQuery.dataset.reportPermission && !permissions.includes(dataQuery.dataset.reportPermission)) {
                setConversation({ screenId, messages: [...messages, userMessage, { role: 'assistant', content: `${dataQuery.dataset.title} raporu için ayrıca rapor izni gerekiyor. İstek Gemini’ye gönderilmedi.` }] });
                return;
            }
            setConversation({ screenId, messages: [...messages, userMessage] });
            setSending(true);
            try {
                const response = await apiFetch(dataQuery.dataset.url);
                const payload = await response.json().catch(() => []);
                if (!response.ok) throw new Error(payload?.message || `${dataQuery.dataset.title} alınamadı.`);
                const rows = Array.isArray(payload) ? payload : [];
                const report = buildLocalReport(rows, dataQuery.dataset, dataQuery.report);
                setConversation({ screenId, messages: [...messages, userMessage, { role: 'assistant', content: report.summary, action: { type: 'local_report', ...report, screenId: dataQuery.screen.id, title: dataQuery.dataset.title } }] });
            } catch (error) {
                setConversation({ screenId, messages: [...messages, userMessage, { role: 'assistant', content: error.message }] });
            } finally {
                setSending(false);
            }
            return;
        }

        const warehouseUpdateCommand = parseWarehouseUpdateCommand(question);
        if (warehouseUpdateCommand.isCommand) {
            const userMessage = { role: 'user', content: question };
            setDraft('');
            setNavigationNotice(null);
            setErrorState({ screenId, message: '' });
            if (!permissions.includes('warehouses.read') || !permissions.includes('warehouses.update')) {
                setConversation({ screenId, messages: [...messages, userMessage, { role: 'assistant', content: 'Depo adını değiştirmek için depo görüntüleme ve depo düzenleme yetkisi gerekiyor. İsteğiniz Gemini’ye gönderilmedi.' }] });
                return;
            }
            try {
                const response = await apiFetch(WAREHOUSES_URL);
                if (!response.ok) throw new Error('Depo listesi alınamadı. API yanıtını kontrol edin.');
                const warehouses = await response.json();
                const matches = warehouses.filter((warehouse) => normalizeTurkish(String(warehouse.code || '').trim()) === normalizeTurkish(warehouseUpdateCommand.action?.code || ''));
                const assistantMessage = matches.length !== 1
                    ? { role: 'assistant', content: matches.length ? `“${warehouseUpdateCommand.action?.code}” koduyla birden fazla depo bulundu. Değişiklik yapılmadı.` : `“${warehouseUpdateCommand.action?.code}” kodlu depo bulunamadı. Değişiklik yapılmadı.` }
                    : warehouseUpdateCommand.action
                        ? { role: 'assistant', content: 'Depo değişikliği taslağı hazır. Mevcut ve yeni bilgiyi kontrol edip onayla; komut Gemini’ye gönderilmedi.', action: { ...warehouseUpdateCommand.action, warehouseId: matches[0].id, currentName: matches[0].name, currentIsActive: matches[0].isActive } }
                        : { role: 'assistant', content: 'Depo kodunu ve yeni adını eşleştiremedim. Örnek: “3000 kodlu depo tanımı HAMMADDE DEPOSU olsun”. Komut Gemini’ye gönderilmedi.' };
                setConversation({ screenId, messages: [...messages, userMessage, assistantMessage] });
            } catch (error) {
                setConversation({ screenId, messages: [...messages, userMessage, { role: 'assistant', content: error.message }] });
            }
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

        const movementCommand = parseMovementCommand(question);
        if (movementCommand.isCommand) {
            const canCreateMovement = permissions.includes('stock-movements.create') && permissions.includes('stock-movements.read') && permissions.includes('items.read') && permissions.includes('warehouses.read');
            const assistantMessage = !canCreateMovement
                ? { role: 'assistant', content: 'Stok hareketi oluşturmak için stok hareketi ve malzeme/depo görüntüleme izinleri gerekiyor. İstek Gemini’ye gönderilmedi.' }
                : movementCommand.action
                    ? { role: 'assistant', content: 'Stok hareketi taslağı hazır. Miktarı kontrol edip onayla; eksi stok kontrolünü HYS API yapacak.', action: movementCommand.action }
                    : { role: 'assistant', content: 'Stok hareketini eşleştiremedim. Örnek: “3000 deposuna 1000 kodlu malzemeden 5 adet stok girişi yap” veya “3000 deposuna 1000 kodlu malzemeden 5 adet stok çıkışı yap”. İstek Gemini’ye gönderilmedi.' };
            setConversation({ screenId, messages: [...messages, { role: 'user', content: question }, assistantMessage] });
            setDraft(''); setNavigationNotice(null); setErrorState({ screenId, message: '' });
            return;
        }

        const assetCommand = parseAssetCreationCommand(question);
        if (assetCommand.isCommand) {
            const canCreateAsset = permissions.includes('fixed-assets.create') && permissions.includes('fixed-assets.read');
            const assistantMessage = !canCreateAsset
                ? { role: 'assistant', content: 'Demirbaş oluşturmak için demirbaş görüntüleme ve oluşturma yetkisi gerekiyor. İstek Gemini’ye gönderilmedi.' }
                : assetCommand.action
                    ? { role: 'assistant', content: 'Demirbaş taslağı hazır. Kaydetmeden önce kontrol edip onayla; bu komut Gemini’ye gönderilmedi.', action: assetCommand.action }
                    : { role: 'assistant', content: 'Demirbaş bilgilerini eşleştiremedim. Örnek: “DM-101 kodlu Forklift demirbaşını oluştur, kategori İş Makinesi, marka Toyota”. İstek Gemini’ye gönderilmedi.' };
            setConversation({ screenId, messages: [...messages, { role: 'user', content: question }, assistantMessage] });
            setDraft(''); setNavigationNotice(null); setErrorState({ screenId, message: '' });
            return;
        }

        const custodyCommand = parseCustodyCommand(question);
        if (custodyCommand.isCommand) {
            const isReturn = custodyCommand.action?.type === 'return_custody';
            const requiredPermission = isReturn ? 'asset-custodies.update' : 'asset-custodies.create';
            const canAssign = permissions.includes(requiredPermission) && permissions.includes('asset-custodies.read') && permissions.includes('fixed-assets.read');
            const assistantMessage = !canAssign
                ? { role: 'assistant', content: 'Zimmet işlemi için zimmet kaydı yetkisi ve demirbaş görüntüleme izni gerekiyor. İstek Gemini’ye gönderilmedi.' }
                : custodyCommand.action
                    ? { role: 'assistant', content: isReturn ? 'Demirbaş iade taslağı hazır. Aktif zimmet kaydını kontrol edip onayla.' : 'Zimmet taslağı hazır. Demirbaş ve teslim alanı kontrol edip onayla.', action: custodyCommand.action }
                    : { role: 'assistant', content: 'Zimmet komutunu eşleştiremedim. Örnek: “DM-101 kodlu demirbaşı Ayşe Yılmaz’a zimmetle, birim Bilgi İşlem” veya “DM-101 kodlu demirbaşı iade al”. İstek Gemini’ye gönderilmedi.' };
            setConversation({ screenId, messages: [...messages, { role: 'user', content: question }, assistantMessage] });
            setDraft(''); setNavigationNotice(null); setErrorState({ screenId, message: '' });
            return;
        }

        const contractCommand = parseContractCreationCommand(question);
        if (contractCommand.isCommand) {
            const canCreateContract = permissions.includes('contracts.create') && permissions.includes('contracts.read');
            const assistantMessage = !canCreateContract
                ? { role: 'assistant', content: 'Sözleşme oluşturmak için sözleşme görüntüleme ve oluşturma yetkisi gerekiyor. İstek Gemini’ye gönderilmedi.' }
                : contractCommand.action
                    ? { role: 'assistant', content: 'Sözleşme ve birim fiyat taslağı hazır. Bilgileri onaylamadan kaydetmem; bu komut Gemini’ye gönderilmedi.', action: contractCommand.action }
                    : { role: 'assistant', content: 'Sözleşme için zorunlu alanlar eksik. Örnek: “S-01 numaralı sözleşme oluştur, adı Bakım, müşteri ABC, başlangıç 2026-01-01, para birimi TRY, fiyat kodu BF-1 açıklaması Bakım birim Adet fiyat 1000”. İstek Gemini’ye gönderilmedi.' };
            setConversation({ screenId, messages: [...messages, { role: 'user', content: question }, assistantMessage] });
            setDraft(''); setNavigationNotice(null); setErrorState({ screenId, message: '' });
            return;
        }

        const billingCommand = parseBillingCommand(question);
        if (billingCommand.isCommand) {
            const isApprove = billingCommand.action?.type === 'approve_billing';
            const needed = isApprove ? 'progress-billings.approve' : 'progress-billings.create';
            const canProcess = permissions.includes(needed) && permissions.includes('progress-billings.read') && (isApprove || permissions.includes('contracts.read'));
            const assistantMessage = !canProcess
                ? { role: 'assistant', content: 'Hakediş işlemi için gereken görüntüleme ve işlem yetkileriniz yok. İstek Gemini’ye gönderilmedi.' }
                : billingCommand.action
                    ? { role: 'assistant', content: isApprove ? 'Hakediş onay taslağı hazır. Durumunu kontrol edip onayla.' : 'Hakediş taslağı hazır. Sözleşme, dönem, fiyat kodu ve miktarı onayla.', action: billingCommand.action }
                    : { role: 'assistant', content: 'Hakediş komutunu eşleştiremedim. Örnek: “HKB-01 numaralı hakedişi oluştur, sözleşme S-01, dönem 2026-01-01 - 2026-01-31, fiyat BF-1 miktar 5” veya “HKB-01 numaralı hakedişi onayla”. İstek Gemini’ye gönderilmedi.' };
            setConversation({ screenId, messages: [...messages, { role: 'user', content: question }, assistantMessage] });
            setDraft(''); setNavigationNotice(null); setErrorState({ screenId, message: '' });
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

    const confirmRecordUpdate = async (messageIndex, action) => {
        if (creatingMessageIndex !== null) return;
        const configurations = {
            item: { url: ITEMS_URL, title: 'Malzeme' },
            asset: { url: FIXED_ASSETS_URL, title: 'Demirbaş' },
            contract: { url: CONTRACTS_URL, title: 'Sözleşme' },
            movement: { url: MOVEMENTS_URL, title: 'Stok hareketi' },
            transfer: { url: `${MOVEMENTS_URL}/transfers`, title: 'Depo transferi' },
            billing: { url: BILLINGS_URL, title: 'Hakediş' },
            integration: { url: EXTERNAL_CONNECTIONS_URL, title: 'Dış bağlantı' },
        };
        const config = configurations[action.entityType];
        if (!config) return;
        setCreatingMessageIndex(messageIndex);
        updateMessageAction(messageIndex, (current) => ({ ...current, status: 'saving', error: '' }));
        try {
            const listResponse = await apiFetch(config.url);
            if (!listResponse.ok) throw new Error(`${config.title} listesi alınamadı; değişiklik yapılmadı.`);
            const records = await listResponse.json();
            const record = records.find((item) => item.id === action.recordId || item.documentNo === action.recordId);
            if (!record) throw new Error(`${config.title} kaydı artık bulunamadı.`);
            if (String(record[action.field] ?? '') !== String(action.currentValue ?? ''))
                throw new Error('Kayıt önizlemeden sonra değişmiş. Güncel değeri yeniden sorgulayıp tekrar deneyin.');

            let payload;
            if (action.entityType === 'item') {
                payload = {
                    code: record.code, name: record.name, unit: record.unit, category: record.category,
                    minimumStockLevel: record.minimumStockLevel, isActive: record.isActive,
                    sourceType: record.sourceType, externalReferenceId: record.externalReferenceId,
                };
            } else if (action.entityType === 'asset') {
                payload = {
                    code: record.code, name: record.name, category: record.category, brand: record.brand,
                    model: record.model, serialNumber: record.serialNumber, purchaseDate: record.purchaseDate,
                    purchaseCost: record.purchaseCost, description: record.description, isActive: record.isActive,
                };
            } else if (action.entityType === 'movement') {
                payload = {
                    documentNo: record.documentNo, movementDate: record.movementDate, movementType: record.movementType,
                    warehouseId: record.warehouseId, itemId: record.itemId, quantity: record.quantity,
                    unitPrice: record.unitPrice, description: record.description,
                    sourceType: record.sourceType, externalReferenceId: record.externalReferenceId,
                };
            } else if (action.entityType === 'transfer') {
                payload = {
                    documentNo: record.documentNo, movementDate: record.movementDate,
                    fromWarehouseId: record.fromWarehouseId, toWarehouseId: record.toWarehouseId,
                    itemId: record.itemId, quantity: record.quantity, unitPrice: record.unitPrice,
                    description: record.description, sourceType: record.sourceType,
                    externalReferenceId: record.externalReferenceId,
                };
            } else if (action.entityType === 'integration') {
                payload = { name: record.name, type: record.type, isActive: record.isActive, settings: record.settings || {} };
            } else if (action.entityType === 'billing') {
                if (record.status !== 'Draft') throw new Error('Onaylanmış hakediş düzenlenemez.');
                const contractsResponse = await apiFetch(CONTRACTS_URL);
                if (!contractsResponse.ok) throw new Error('Sözleşme ve birim fiyat listesi alınamadı; hakediş değiştirilmedi.');
                const contracts = await contractsResponse.json();
                const contract = contracts.find((item) => item.id === record.contractId);
                if (!contract) throw new Error('Hakedişin sözleşmesi bulunamadı.');
                const lines = (record.lines || []).map((line) => {
                    const price = (contract.unitPrices || []).find((item) => normalizeTurkish(item.code || '') === normalizeTurkish(line.priceCode || ''));
                    if (!price) throw new Error(`“${line.priceCode}” birim fiyatı sözleşmede bulunamadı; hakediş değiştirilmedi.`);
                    return { unitPriceId: price.id, quantity: line.quantity };
                });
                payload = {
                    documentNo: record.documentNo, contractId: record.contractId,
                    documentDate: record.documentDate, periodStart: record.periodStart, periodEnd: record.periodEnd,
                    note: action.newValue, lines,
                };
            } else {
                payload = {
                    number: record.number, name: record.name, customerName: record.customerName,
                    startDate: record.startDate, endDate: record.endDate, currencyCode: record.currencyCode,
                    isActive: record.isActive,
                    unitPrices: (record.unitPrices || []).map((price) => ({ id: price.id, code: price.code, description: price.description, unit: price.unit, unitPrice: price.unitPrice })),
                };
            }
            payload[action.field] = action.newValue;
            const updateUrl = action.entityType === 'transfer'
                ? `${MOVEMENTS_URL}/transfer/${encodeURIComponent(record.documentNo)}`
                : `${config.url}/${record.id}`;
            const response = await apiFetch(updateUrl, {
                method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
            });
            if (!response.ok) throw new Error((await response.text()) || `${config.title} değiştirilemedi.`);
            updateMessageAction(messageIndex, (current) => ({ ...current, status: 'updated', currentValue: action.newValue }));
        } catch (error) {
            updateMessageAction(messageIndex, (current) => ({ ...current, status: 'error', error: error.message }));
        } finally {
            setCreatingMessageIndex(null);
        }
    };

    const confirmUserStatusUpdate = async (messageIndex, action) => {
        if (creatingMessageIndex !== null) return;
        setCreatingMessageIndex(messageIndex);
        updateMessageAction(messageIndex, (current) => ({ ...current, status: 'saving', error: '' }));
        try {
            const listResponse = await apiFetch(`${ADMIN_URL}/users`);
            if (!listResponse.ok) throw new Error('Kullanıcı listesi alınamadı; değişiklik yapılmadı.');
            const users = await listResponse.json();
            const user = users.find((item) => item.id === action.userId);
            if (!user) throw new Error('Kullanıcı kaydı artık bulunamadı.');
            if (user.isActive !== action.currentIsActive) throw new Error('Kullanıcı durumu onaydan önce değişmiş. Listeyi yenileyip tekrar deneyin.');
            const response = await apiFetch(`${ADMIN_URL}/users/${user.id}`, {
                method: 'PUT', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userName: user.userName, displayName: user.displayName, roleId: user.roleId, isActive: action.isActive }),
            });
            if (!response.ok) throw new Error((await response.text()) || 'Kullanıcı durumu güncellenemedi.');
            updateMessageAction(messageIndex, (current) => ({ ...current, status: 'updated' }));
        } catch (error) {
            updateMessageAction(messageIndex, (current) => ({ ...current, status: 'error', error: error.message }));
        } finally {
            setCreatingMessageIndex(null);
        }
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

    const confirmWarehouseUpdate = async (messageIndex, action) => {
        if (creatingMessageIndex !== null) return;
        setCreatingMessageIndex(messageIndex);
        updateMessageAction(messageIndex, (current) => ({ ...current, status: 'saving', error: '' }));
        try {
            const listResponse = await apiFetch(WAREHOUSES_URL);
            if (!listResponse.ok) throw new Error('Depo listesi alınamadı; değişiklik yapılmadı.');
            const warehouses = await listResponse.json();
            const matches = warehouses.filter((warehouse) => normalizeTurkish(String(warehouse.code || '').trim()) === normalizeTurkish(action.code));
            if (matches.length !== 1) throw new Error(matches.length ? 'Depo kodu birden fazla kayıtla eşleşti; değişiklik yapılmadı.' : `“${action.code}” kodlu depo artık bulunamadı.`);

            const warehouse = matches[0];
            if ((!action.name || normalizeTurkish(warehouse.name || '') === normalizeTurkish(action.name)) && (action.isActive === null || action.isActive === warehouse.isActive)) {
                updateMessageAction(messageIndex, (current) => ({ ...current, status: 'unchanged' }));
                return;
            }

            const response = await apiFetch(`${WAREHOUSES_URL}/${warehouse.id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    code: warehouse.code,
                    name: action.name || warehouse.name,
                    location: warehouse.location,
                    isActive: action.isActive ?? warehouse.isActive,
                    sourceType: warehouse.sourceType,
                    externalReferenceId: warehouse.externalReferenceId,
                }),
            });
            if (!response.ok) {
                const errorBody = await response.text();
                throw new Error(errorBody || (response.status === 403 ? 'Depo düzenleme yetkiniz yok.' : 'Depo adı güncellenemedi.'));
            }
            updateMessageAction(messageIndex, (current) => ({ ...current, status: 'updated', currentName: action.name || current.currentName, isActive: action.isActive ?? current.isActive }));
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

    const confirmMovementCreation = async (messageIndex, action) => {
        if (creatingMessageIndex !== null) return;
        setCreatingMessageIndex(messageIndex);
        updateMessageAction(messageIndex, (current) => ({ ...current, status: 'saving', error: '' }));
        try {
            const [itemsResponse, warehousesResponse] = await Promise.all([apiFetch(ITEMS_URL), apiFetch(WAREHOUSES_URL)]);
            if (!itemsResponse.ok || !warehousesResponse.ok) throw new Error('Malzeme veya depo listesi alınamadı; stok hareketi oluşturulmadı.');
            const [items, warehouses] = await Promise.all([itemsResponse.json(), warehousesResponse.json()]);
            const itemMatches = items.filter((item) => normalizeTurkish(item.code || '') === normalizeTurkish(action.itemCode));
            const warehouseMatches = warehouses.filter((warehouse) => [warehouse.code, warehouse.name].some((value) => normalizeTurkish(value || '') === normalizeTurkish(action.warehouse)));
            if (itemMatches.length !== 1) throw new Error(itemMatches.length ? 'Malzeme kodu birden fazla kayıtla eşleşti.' : `“${action.itemCode}” kodlu malzeme bulunamadı.`);
            if (warehouseMatches.length !== 1) throw new Error(warehouseMatches.length ? 'Depo birden fazla kayıtla eşleşti; depo kodunu belirt.' : `“${action.warehouse}” deposu bulunamadı.`);
            const response = await apiFetch(MOVEMENTS_URL, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    documentNo: null, movementDate: new Date().toISOString(), movementType: action.movementType,
                    warehouseId: warehouseMatches[0].id, itemId: itemMatches[0].id, quantity: action.quantity,
                    unitPrice: 0, description: 'HYS AI Asistanı üzerinden oluşturuldu', sourceType: 5,
                }),
            });
            if (!response.ok) throw new Error((await response.text()) || 'Stok hareketi kaydedilemedi.');
            const result = await response.json();
            updateMessageAction(messageIndex, (current) => ({ ...current, status: 'created', documentNo: result.documentNo }));
        } catch (error) {
            updateMessageAction(messageIndex, (current) => ({ ...current, status: 'error', error: error.message }));
        } finally {
            setCreatingMessageIndex(null);
        }
    };

    const confirmAssetCreation = async (messageIndex, action) => {
        if (creatingMessageIndex !== null) return;
        setCreatingMessageIndex(messageIndex);
        updateMessageAction(messageIndex, (current) => ({ ...current, status: 'saving', error: '' }));
        try {
            const response = await apiFetch(FIXED_ASSETS_URL, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    code: action.code, name: action.name, category: action.category,
                    brand: action.brand, model: action.model, serialNumber: action.serialNumber,
                    purchaseDate: action.purchaseDate, purchaseCost: action.purchaseCost,
                    description: action.description, isActive: true,
                }),
            });
            if (!response.ok) throw new Error((await response.text()) || 'Demirbaş kaydedilemedi.');
            const result = await response.json();
            updateMessageAction(messageIndex, (current) => ({ ...current, status: 'created', createdId: result.id }));
        } catch (error) {
            updateMessageAction(messageIndex, (current) => ({ ...current, status: 'error', error: error.message }));
        } finally {
            setCreatingMessageIndex(null);
        }
    };

    const confirmCustodyAction = async (messageIndex, action) => {
        if (creatingMessageIndex !== null) return;
        setCreatingMessageIndex(messageIndex);
        updateMessageAction(messageIndex, (current) => ({ ...current, status: 'saving', error: '' }));
        try {
            if (action.type === 'return_custody') {
                const response = await apiFetch(`${CUSTODIES_URL}?activeOnly=true`);
                if (!response.ok) throw new Error('Aktif zimmetler alınamadı; iade kaydı oluşturulmadı.');
                const records = await response.json();
                const matches = records.filter((record) => normalizeTurkish(record.assetCode || '') === normalizeTurkish(action.assetCode));
                if (matches.length !== 1) throw new Error(matches.length ? 'Bu demirbaş için birden fazla aktif zimmet bulundu.' : `“${action.assetCode}” kodlu demirbaşta aktif zimmet yok.`);
                const returnResponse = await apiFetch(`${CUSTODIES_URL}/${matches[0].id}/return`, {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ returnNote: action.returnNote || 'HYS AI Asistanı üzerinden iade edildi' }),
                });
                if (!returnResponse.ok) throw new Error((await returnResponse.text()) || 'Demirbaş iadesi kaydedilemedi.');
                updateMessageAction(messageIndex, (current) => ({ ...current, status: 'created', recipientName: matches[0].recipientName }));
                return;
            }

            const assetResponse = await apiFetch(FIXED_ASSETS_URL);
            if (!assetResponse.ok) throw new Error('Demirbaş listesi alınamadı; zimmet oluşturulmadı.');
            const assets = await assetResponse.json();
            const matches = assets.filter((asset) => normalizeTurkish(asset.code || '') === normalizeTurkish(action.assetCode));
            if (matches.length !== 1) throw new Error(matches.length ? 'Demirbaş kodu birden fazla kayıtla eşleşti.' : `“${action.assetCode}” kodlu demirbaş bulunamadı.`);
            const response = await apiFetch(CUSTODIES_URL, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ assetId: matches[0].id, recipientName: action.recipientName, department: action.department, assignmentNote: action.assignmentNote }),
            });
            if (!response.ok) throw new Error((await response.text()) || 'Zimmet kaydedilemedi.');
            const result = await response.json();
            updateMessageAction(messageIndex, (current) => ({ ...current, status: 'created', createdId: result.id }));
        } catch (error) {
            updateMessageAction(messageIndex, (current) => ({ ...current, status: 'error', error: error.message }));
        } finally {
            setCreatingMessageIndex(null);
        }
    };

    const confirmContractCreation = async (messageIndex, action) => {
        if (creatingMessageIndex !== null) return;
        setCreatingMessageIndex(messageIndex);
        updateMessageAction(messageIndex, (current) => ({ ...current, status: 'saving', error: '' }));
        try {
            const response = await apiFetch(CONTRACTS_URL, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    number: action.number, name: action.name, customerName: action.customerName,
                    startDate: action.startDate, endDate: action.endDate, currencyCode: action.currencyCode,
                    isActive: true, unitPrices: action.unitPrices,
                }),
            });
            if (!response.ok) throw new Error((await response.text()) || 'Sözleşme kaydedilemedi.');
            const result = await response.json();
            updateMessageAction(messageIndex, (current) => ({ ...current, status: 'created', createdId: result.id }));
        } catch (error) {
            updateMessageAction(messageIndex, (current) => ({ ...current, status: 'error', error: error.message }));
        } finally {
            setCreatingMessageIndex(null);
        }
    };

    const confirmBillingAction = async (messageIndex, action) => {
        if (creatingMessageIndex !== null) return;
        setCreatingMessageIndex(messageIndex);
        updateMessageAction(messageIndex, (current) => ({ ...current, status: 'saving', error: '' }));
        try {
            if (action.type === 'approve_billing') {
                const listResponse = await apiFetch(BILLINGS_URL);
                if (!listResponse.ok) throw new Error('Hakediş listesi alınamadı.');
                const documents = await listResponse.json();
                const matches = documents.filter((document) => normalizeTurkish(document.documentNo || '') === normalizeTurkish(action.documentNo));
                if (matches.length !== 1) throw new Error(matches.length ? 'Hakediş numarası birden fazla kayıtla eşleşti.' : `“${action.documentNo}” numaralı hakediş bulunamadı.`);
                const response = await apiFetch(`${BILLINGS_URL}/${matches[0].id}/approve`, { method: 'POST' });
                if (!response.ok) throw new Error((await response.text()) || 'Hakediş onaylanamadı.');
                updateMessageAction(messageIndex, (current) => ({ ...current, status: 'created' }));
                return;
            }

            const contractsResponse = await apiFetch(CONTRACTS_URL);
            if (!contractsResponse.ok) throw new Error('Sözleşme listesi alınamadı; hakediş oluşturulmadı.');
            const contracts = await contractsResponse.json();
            const matches = contracts.filter((contract) => normalizeTurkish(contract.number || '') === normalizeTurkish(action.contractNumber));
            if (matches.length !== 1) throw new Error(matches.length ? 'Sözleşme numarası birden fazla kayıtla eşleşti.' : `“${action.contractNumber}” sözleşmesi bulunamadı.`);
            const unitPrices = matches[0].unitPrices || [];
            const priceMatches = unitPrices.filter((price) => normalizeTurkish(price.code || '') === normalizeTurkish(action.priceCode));
            if (priceMatches.length !== 1) throw new Error(priceMatches.length ? 'Birim fiyat kodu bu sözleşmede birden fazla.' : `“${action.priceCode}” fiyat kodu sözleşmede bulunamadı.`);
            const response = await apiFetch(BILLINGS_URL, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    documentNo: action.documentNo, contractId: matches[0].id,
                    documentDate: action.documentDate, periodStart: action.periodStart, periodEnd: action.periodEnd,
                    note: 'HYS AI Asistanı üzerinden oluşturuldu',
                    lines: [{ unitPriceId: priceMatches[0].id, quantity: action.quantity }],
                }),
            });
            if (!response.ok) throw new Error((await response.text()) || 'Hakediş kaydedilemedi.');
            const result = await response.json();
            updateMessageAction(messageIndex, (current) => ({ ...current, status: 'created', createdId: result.id, totalAmount: result.totalAmount }));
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
                .hys-ai-panel { position: fixed; z-index: 1400; top: 56px; right: 0; bottom: 0; width: min(380px, 100vw); display: flex; flex-direction: column; background: #fff; border-left: 1px solid #cbd5e1; box-shadow: -8px 0 24px #0f172a12; color: #1e293b; font-family: system-ui, -apple-system, sans-serif; }
                .hys-ai-panel button { font-family: inherit; transition: filter 120ms ease, box-shadow 120ms ease; }
                .hys-ai-panel button:hover:not(:disabled) { filter: brightness(0.97); }
                .hys-ai-panel button:focus-visible, .hys-ai-panel input:focus-visible, .hys-ai-panel select:focus-visible, .hys-ai-panel textarea:focus-visible { outline: 2px solid var(--hys-accent); outline-offset: 2px; }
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
                            {message.action?.type === 'local_report' && (
                                <div style={{ width: 'min(100%, 340px)', boxSizing: 'border-box', marginTop: 8, padding: 10, border: '1px solid #cbd5e1', borderRadius: 9, background: '#fff' }}>
                                    <div style={{ overflowX: 'auto', maxHeight: 260 }}>
                                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
                                            <thead><tr>{message.action.columns.map(([key, label]) => <th key={key} style={{ position: 'sticky', top: 0, padding: 6, textAlign: 'left', background: '#f1f5f9', borderBottom: '1px solid #cbd5e1' }}>{label}</th>)}</tr></thead>
                                            <tbody>{message.action.rows.length === 0
                                                ? <tr><td colSpan={message.action.columns.length} style={{ padding: 8, color: '#64748b' }}>Kayıt bulunamadı.</td></tr>
                                                : message.action.rows.map((row, rowIndex) => <tr key={row.id ?? row.name ?? rowIndex}>
                                                    {message.action.columns.map(([key]) => {
                                                        let value = row?.[key];
                                                        if (typeof value === 'boolean') value = value ? 'Aktif' : 'Pasif';
                                                        if (typeof value === 'number') value = value.toLocaleString('tr-TR');
                                                        if (Array.isArray(value)) value = value.join(', ');
                                                        if (typeof value === 'string' && /date|assignedAt|returnedAt/i.test(key) && value) value = new Date(value).toLocaleDateString('tr-TR');
                                                        return <td key={key} style={{ padding: 6, borderBottom: '1px solid #e2e8f0', whiteSpace: 'nowrap' }}>{value ?? '—'}</td>;
                                                    })}
                                                </tr>)}
                                            </tbody>
                                        </table>
                                    </div>
                                    <button type="button" onClick={() => onNavigate(message.action.screenId)} style={{ marginTop: 8, padding: '6px 9px', border: 0, borderRadius: 6, background: '#dbeafe', color: '#1d4ed8', cursor: 'pointer', fontSize: 11 }}>{message.action.title} ekranını aç</button>
                                </div>
                            )}
                            {message.action?.type === 'update_user_status' && (
                                <div style={{ width: 'min(100%, 320px)', boxSizing: 'border-box', marginTop: 8, padding: 12, border: '1px solid #cbd5e1', borderRadius: 9, background: '#fff' }}>
                                    <strong style={{ display: 'block', marginBottom: 8, color: '#0f172a', fontSize: 13 }}>Kullanıcı durumu onayı</strong>
                                    <div style={{ color: '#334155', fontSize: 12, lineHeight: 1.7 }}>
                                        <div><b>Kullanıcı:</b> {message.action.displayName} · {message.action.userName}</div>
                                        <div><b>Mevcut durum:</b> {message.action.currentIsActive ? 'Aktif' : 'Pasif'}</div>
                                        <div><b>Yeni durum:</b> {message.action.isActive ? 'Aktif' : 'Pasif'}</div>
                                    </div>
                                    {['pending', 'error'].includes(message.action.status) && <div style={{ display: 'flex', gap: 7, marginTop: 10 }}>
                                        <button type="button" disabled={creatingMessageIndex !== null} onClick={() => confirmUserStatusUpdate(index, message.action)} style={{ padding: '7px 10px', border: 0, borderRadius: 6, background: '#15803d', color: '#fff', fontSize: 12, fontWeight: 600 }}>{message.action.status === 'error' ? 'Tekrar dene' : 'Durumu değiştir'}</button>
                                        <button type="button" disabled={creatingMessageIndex !== null} onClick={() => updateMessageAction(index, (current) => ({ ...current, status: 'cancelled' }))} style={{ padding: '7px 10px', border: '1px solid #cbd5e1', borderRadius: 6, background: '#fff', color: '#334155', fontSize: 12 }}>Vazgeç</button>
                                    </div>}
                                    {message.action.status === 'saving' && <div style={{ marginTop: 8, color: '#475569', fontSize: 12 }}>Kullanıcı durumu güncelleniyor…</div>}
                                    {message.action.status === 'updated' && <div style={{ marginTop: 8, color: '#166534', fontSize: 12 }}>Kullanıcı durumu güncellendi.</div>}
                                    {message.action.status === 'cancelled' && <div style={{ marginTop: 8, color: '#64748b', fontSize: 12 }}>Değişiklik iptal edildi.</div>}
                                    {message.action.error && <div role="alert" style={{ marginTop: 8, color: '#b91c1c', fontSize: 12 }}>{message.action.error}</div>}
                                </div>
                            )}
                            {message.action?.type === 'update_record' && (
                                <div style={{ width: 'min(100%, 320px)', boxSizing: 'border-box', marginTop: 8, padding: 12, border: '1px solid #cbd5e1', borderRadius: 9, background: '#fff' }}>
                                    <strong style={{ display: 'block', marginBottom: 8, color: '#0f172a', fontSize: 13 }}>Kayıt değişikliği onayı</strong>
                                    <div style={{ color: '#334155', fontSize: 12, lineHeight: 1.7 }}>
                                        <div><b>Kod / no:</b> {message.action.code}</div>
                                        <div><b>Alan:</b> {message.action.fieldLabel}</div>
                                        <div><b>Eski değer:</b> {String(message.action.currentValue ?? '—')}</div>
                                        <div><b>Yeni değer:</b> {typeof message.action.newValue === 'boolean' ? (message.action.newValue ? 'Aktif' : 'Pasif') : String(message.action.newValue)}</div>
                                    </div>
                                    {['pending', 'error'].includes(message.action.status) && <div style={{ display: 'flex', gap: 7, marginTop: 10 }}>
                                        <button type="button" disabled={creatingMessageIndex !== null} onClick={() => confirmRecordUpdate(index, message.action)} style={{ padding: '7px 10px', border: 0, borderRadius: 6, background: '#15803d', color: '#fff', fontSize: 12, fontWeight: 600 }}>{message.action.status === 'error' ? 'Tekrar dene' : 'Değişikliği kaydet'}</button>
                                        <button type="button" disabled={creatingMessageIndex !== null} onClick={() => updateMessageAction(index, (current) => ({ ...current, status: 'cancelled' }))} style={{ padding: '7px 10px', border: '1px solid #cbd5e1', borderRadius: 6, background: '#fff', color: '#334155', fontSize: 12 }}>Vazgeç</button>
                                    </div>}
                                    {message.action.status === 'saving' && <div style={{ marginTop: 8, color: '#475569', fontSize: 12 }}>Kayıt güncelleniyor…</div>}
                                    {message.action.status === 'updated' && <div style={{ marginTop: 8, color: '#166534', fontSize: 12 }}>Değişiklik kaydedildi.</div>}
                                    {message.action.status === 'cancelled' && <div style={{ marginTop: 8, color: '#64748b', fontSize: 12 }}>Değişiklik iptal edildi.</div>}
                                    {message.action.error && <div role="alert" style={{ marginTop: 8, color: '#b91c1c', fontSize: 12 }}>{message.action.error}</div>}
                                </div>
                            )}
                            {message.action?.type === 'update_warehouse' && (
                                <div style={{ width: 'min(100%, 310px)', boxSizing: 'border-box', marginTop: 8, padding: 12, border: '1px solid #cbd5e1', borderRadius: 9, background: '#fff' }}>
                                    <strong style={{ display: 'block', marginBottom: 8, color: '#0f172a', fontSize: 13 }}>Depo değişikliği onayı</strong>
                                    <div style={{ color: '#334155', fontSize: 12, lineHeight: 1.7 }}>
                                        <div><b>Depo kodu:</b> {message.action.code}</div>
                                        {message.action.name && <><div><b>Mevcut ad:</b> {message.action.currentName}</div><div><b>Yeni ad:</b> {message.action.name}</div></>}
                                        {message.action.isActive !== null && message.action.isActive !== undefined && <><div><b>Mevcut durum:</b> {message.action.currentIsActive ? 'Aktif' : 'Pasif'}</div><div><b>Yeni durum:</b> {message.action.isActive ? 'Aktif' : 'Pasif'}</div></>}
                                    </div>
                                    {['pending', 'error'].includes(message.action.status) && <div style={{ display: 'flex', gap: 7, marginTop: 10 }}>
                                        <button type="button" disabled={creatingMessageIndex !== null} onClick={() => confirmWarehouseUpdate(index, message.action)} style={{ padding: '7px 10px', border: 0, borderRadius: 6, background: '#15803d', color: '#fff', fontSize: 12, fontWeight: 600 }}>{message.action.status === 'error' ? 'Tekrar dene' : message.action.isActive !== null && message.action.isActive !== undefined ? 'Depo durumunu değiştir' : 'Depo adını değiştir'}</button>
                                        <button type="button" disabled={creatingMessageIndex !== null} onClick={() => updateMessageAction(index, (current) => ({ ...current, status: 'cancelled' }))} style={{ padding: '7px 10px', border: '1px solid #cbd5e1', borderRadius: 6, background: '#fff', color: '#334155', fontSize: 12 }}>Vazgeç</button>
                                    </div>}
                                    {message.action.status === 'saving' && <div style={{ marginTop: 8, color: '#475569', fontSize: 12 }}>Depo güncelleniyor…</div>}
                                    {message.action.status === 'updated' && <div style={{ marginTop: 8, color: '#166534', fontSize: 12 }}>{message.action.name ? `Depo adı “${message.action.currentName}” olarak güncellendi.` : `Depo ${message.action.isActive ? 'aktif edildi' : 'pasife alındı'}.`}</div>}
                                    {message.action.status === 'unchanged' && <div style={{ marginTop: 8, color: '#475569', fontSize: 12 }}>Depo adı zaten bu şekilde.</div>}
                                    {message.action.status === 'cancelled' && <div style={{ marginTop: 8, color: '#64748b', fontSize: 12 }}>Değişiklik iptal edildi.</div>}
                                    {message.action.error && <div role="alert" style={{ marginTop: 8, color: '#b91c1c', fontSize: 12 }}>{message.action.error}</div>}
                                </div>
                            )}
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
                            {message.action?.type === 'create_asset' && (
                                <div style={{ width: 'min(100%, 310px)', boxSizing: 'border-box', marginTop: 8, padding: 12, border: '1px solid #cbd5e1', borderRadius: 9, background: '#fff' }}>
                                    <strong style={{ display: 'block', marginBottom: 8, color: '#0f172a', fontSize: 13 }}>Demirbaş oluşturma onayı</strong>
                                    <div style={{ color: '#334155', fontSize: 12, lineHeight: 1.7 }}>
                                        <div><b>Kod / ad:</b> {message.action.code} · {message.action.name}</div>
                                        <div><b>Kategori:</b> {message.action.category}</div>
                                        {message.action.brand && <div><b>Marka:</b> {message.action.brand}</div>}
                                        {message.action.model && <div><b>Model:</b> {message.action.model}</div>}
                                        {message.action.serialNumber && <div><b>Seri no:</b> {message.action.serialNumber}</div>}
                                        {message.action.purchaseCost != null && <div><b>Alış bedeli:</b> {message.action.purchaseCost.toLocaleString('tr-TR')}</div>}
                                    </div>
                                    {['pending', 'error'].includes(message.action.status) && <div style={{ display: 'flex', gap: 7, marginTop: 10 }}>
                                        <button type="button" disabled={creatingMessageIndex !== null} onClick={() => confirmAssetCreation(index, message.action)} style={{ padding: '7px 10px', border: 0, borderRadius: 6, background: '#15803d', color: '#fff', fontSize: 12, fontWeight: 600 }}>{message.action.status === 'error' ? 'Tekrar dene' : 'Demirbaşı oluştur'}</button>
                                        <button type="button" disabled={creatingMessageIndex !== null} onClick={() => updateMessageAction(index, (current) => ({ ...current, status: 'cancelled' }))} style={{ padding: '7px 10px', border: '1px solid #cbd5e1', borderRadius: 6, background: '#fff', color: '#334155', fontSize: 12 }}>Vazgeç</button>
                                    </div>}
                                    {message.action.status === 'saving' && <div style={{ marginTop: 8, color: '#475569', fontSize: 12 }}>Demirbaş kaydediliyor…</div>}
                                    {message.action.status === 'created' && <div style={{ marginTop: 8, color: '#166534', fontSize: 12 }}>Demirbaş oluşturuldu.</div>}
                                    {message.action.status === 'cancelled' && <div style={{ marginTop: 8, color: '#64748b', fontSize: 12 }}>İşlem iptal edildi.</div>}
                                    {message.action.error && <div role="alert" style={{ marginTop: 8, color: '#b91c1c', fontSize: 12 }}>{message.action.error}</div>}
                                </div>
                            )}
                            {['assign_custody', 'return_custody'].includes(message.action?.type) && (
                                <div style={{ width: 'min(100%, 310px)', boxSizing: 'border-box', marginTop: 8, padding: 12, border: '1px solid #cbd5e1', borderRadius: 9, background: '#fff' }}>
                                    <strong style={{ display: 'block', marginBottom: 8, color: '#0f172a', fontSize: 13 }}>{message.action.type === 'assign_custody' ? 'Zimmet onayı' : 'Demirbaş iade onayı'}</strong>
                                    <div style={{ color: '#334155', fontSize: 12, lineHeight: 1.7 }}>
                                        <div><b>Demirbaş kodu:</b> {message.action.assetCode}</div>
                                        {message.action.type === 'assign_custody' ? <>
                                            <div><b>Teslim alan:</b> {message.action.recipientName}</div>
                                            <div><b>Birim:</b> {message.action.department || 'Belirtilmedi'}</div>
                                        </> : <div><b>Aktif zimmeti kapat:</b> Evet</div>}
                                    </div>
                                    {['pending', 'error'].includes(message.action.status) && <div style={{ display: 'flex', gap: 7, marginTop: 10 }}>
                                        <button type="button" disabled={creatingMessageIndex !== null} onClick={() => confirmCustodyAction(index, message.action)} style={{ padding: '7px 10px', border: 0, borderRadius: 6, background: '#15803d', color: '#fff', fontSize: 12, fontWeight: 600 }}>{message.action.status === 'error' ? 'Tekrar dene' : message.action.type === 'assign_custody' ? 'Zimmeti kaydet' : 'İadeyi kaydet'}</button>
                                        <button type="button" disabled={creatingMessageIndex !== null} onClick={() => updateMessageAction(index, (current) => ({ ...current, status: 'cancelled' }))} style={{ padding: '7px 10px', border: '1px solid #cbd5e1', borderRadius: 6, background: '#fff', color: '#334155', fontSize: 12 }}>Vazgeç</button>
                                    </div>}
                                    {message.action.status === 'saving' && <div style={{ marginTop: 8, color: '#475569', fontSize: 12 }}>İşlem kaydediliyor…</div>}
                                    {message.action.status === 'created' && <div style={{ marginTop: 8, color: '#166534', fontSize: 12 }}>{message.action.type === 'assign_custody' ? 'Zimmet kaydedildi.' : `${message.action.recipientName || 'Teslim alan'} için iade kaydedildi.`}</div>}
                                    {message.action.status === 'cancelled' && <div style={{ marginTop: 8, color: '#64748b', fontSize: 12 }}>İşlem iptal edildi.</div>}
                                    {message.action.error && <div role="alert" style={{ marginTop: 8, color: '#b91c1c', fontSize: 12 }}>{message.action.error}</div>}
                                </div>
                            )}
                            {message.action?.type === 'create_contract' && (
                                <div style={{ width: 'min(100%, 310px)', boxSizing: 'border-box', marginTop: 8, padding: 12, border: '1px solid #cbd5e1', borderRadius: 9, background: '#fff' }}>
                                    <strong style={{ display: 'block', marginBottom: 8, color: '#0f172a', fontSize: 13 }}>Sözleşme oluşturma onayı</strong>
                                    <div style={{ color: '#334155', fontSize: 12, lineHeight: 1.7 }}>
                                        <div><b>No:</b> {message.action.number}</div><div><b>Sözleşme:</b> {message.action.name}</div>
                                        <div><b>Müşteri:</b> {message.action.customerName}</div><div><b>Başlangıç:</b> {message.action.startDate}</div>
                                        <div><b>Fiyat satırı:</b> {message.action.unitPrices[0].code} · {message.action.unitPrices[0].description}</div>
                                        <div><b>Birim fiyat:</b> {message.action.unitPrices[0].unitPrice} {message.action.currencyCode} / {message.action.unitPrices[0].unit}</div>
                                    </div>
                                    {['pending', 'error'].includes(message.action.status) && <div style={{ display: 'flex', gap: 7, marginTop: 10 }}>
                                        <button type="button" disabled={creatingMessageIndex !== null} onClick={() => confirmContractCreation(index, message.action)} style={{ padding: '7px 10px', border: 0, borderRadius: 6, background: '#15803d', color: '#fff', fontSize: 12, fontWeight: 600 }}>{message.action.status === 'error' ? 'Tekrar dene' : 'Sözleşmeyi oluştur'}</button>
                                        <button type="button" disabled={creatingMessageIndex !== null} onClick={() => updateMessageAction(index, (current) => ({ ...current, status: 'cancelled' }))} style={{ padding: '7px 10px', border: '1px solid #cbd5e1', borderRadius: 6, background: '#fff', color: '#334155', fontSize: 12 }}>Vazgeç</button>
                                    </div>}
                                    {message.action.status === 'saving' && <div style={{ marginTop: 8, color: '#475569', fontSize: 12 }}>Sözleşme kaydediliyor…</div>}
                                    {message.action.status === 'created' && <div style={{ marginTop: 8, color: '#166534', fontSize: 12 }}>Sözleşme oluşturuldu.</div>}
                                    {message.action.status === 'cancelled' && <div style={{ marginTop: 8, color: '#64748b', fontSize: 12 }}>İşlem iptal edildi.</div>}
                                    {message.action.error && <div role="alert" style={{ marginTop: 8, color: '#b91c1c', fontSize: 12 }}>{message.action.error}</div>}
                                </div>
                            )}
                            {['create_billing', 'approve_billing'].includes(message.action?.type) && (
                                <div style={{ width: 'min(100%, 310px)', boxSizing: 'border-box', marginTop: 8, padding: 12, border: '1px solid #cbd5e1', borderRadius: 9, background: '#fff' }}>
                                    <strong style={{ display: 'block', marginBottom: 8, color: '#0f172a', fontSize: 13 }}>{message.action.type === 'create_billing' ? 'Hakediş oluşturma onayı' : 'Hakediş onaylama işlemi'}</strong>
                                    <div style={{ color: '#334155', fontSize: 12, lineHeight: 1.7 }}>
                                        <div><b>Hakediş no:</b> {message.action.documentNo}</div>
                                        {message.action.type === 'create_billing' ? <>
                                            <div><b>Sözleşme:</b> {message.action.contractNumber}</div><div><b>Dönem:</b> {message.action.periodStart} – {message.action.periodEnd}</div>
                                            <div><b>Fiyat / miktar:</b> {message.action.priceCode} / {message.action.quantity}</div>
                                        </> : <div><b>Durum:</b> Taslaktan onaylı duruma geçirilecek</div>}
                                    </div>
                                    {['pending', 'error'].includes(message.action.status) && <div style={{ display: 'flex', gap: 7, marginTop: 10 }}>
                                        <button type="button" disabled={creatingMessageIndex !== null} onClick={() => confirmBillingAction(index, message.action)} style={{ padding: '7px 10px', border: 0, borderRadius: 6, background: '#15803d', color: '#fff', fontSize: 12, fontWeight: 600 }}>{message.action.status === 'error' ? 'Tekrar dene' : message.action.type === 'create_billing' ? 'Hakedişi oluştur' : 'Hakedişi onayla'}</button>
                                        <button type="button" disabled={creatingMessageIndex !== null} onClick={() => updateMessageAction(index, (current) => ({ ...current, status: 'cancelled' }))} style={{ padding: '7px 10px', border: '1px solid #cbd5e1', borderRadius: 6, background: '#fff', color: '#334155', fontSize: 12 }}>Vazgeç</button>
                                    </div>}
                                    {message.action.status === 'saving' && <div style={{ marginTop: 8, color: '#475569', fontSize: 12 }}>İşlem kaydediliyor…</div>}
                                    {message.action.status === 'created' && <div style={{ marginTop: 8, color: '#166534', fontSize: 12 }}>{message.action.type === 'create_billing' ? 'Hakediş taslağı oluşturuldu.' : 'Hakediş onaylandı.'}</div>}
                                    {message.action.status === 'cancelled' && <div style={{ marginTop: 8, color: '#64748b', fontSize: 12 }}>İşlem iptal edildi.</div>}
                                    {message.action.error && <div role="alert" style={{ marginTop: 8, color: '#b91c1c', fontSize: 12 }}>{message.action.error}</div>}
                                </div>
                            )}
                            {['create_item', 'create_transfer', 'create_movement'].includes(message.action?.type) && (
                                <div style={{ width: 'min(100%, 310px)', boxSizing: 'border-box', marginTop: 8, padding: 12, border: '1px solid #cbd5e1', borderRadius: 9, background: '#fff' }}>
                                    <strong style={{ display: 'block', marginBottom: 8, color: '#0f172a', fontSize: 13 }}>{message.action.type === 'create_item' ? 'Malzeme kartı oluşturma onayı' : message.action.type === 'create_transfer' ? 'Depo transferi onayı' : 'Stok hareketi onayı'}</strong>
                                    <div style={{ color: '#334155', fontSize: 12, lineHeight: 1.7 }}>
                                        {message.action.type === 'create_item' ? <>
                                            <div><b>Kod:</b> {message.action.code}</div><div><b>Ad:</b> {message.action.name}</div>
                                            <div><b>Birim / kategori:</b> {message.action.unit} / {message.action.category}</div>
                                            <div><b>Minimum stok:</b> {message.action.minimumStockLevel}</div>
                                        </> : message.action.type === 'create_transfer' ? <>
                                            <div><b>Malzeme kodu:</b> {message.action.itemCode}</div><div><b>Miktar:</b> {message.action.quantity}</div>
                                            <div><b>Kaynak:</b> {message.action.fromWarehouse}</div><div><b>Hedef:</b> {message.action.toWarehouse}</div>
                                        </> : <>
                                            <div><b>Tür:</b> {message.action.movementType === 1 ? 'Stok girişi' : 'Stok çıkışı'}</div>
                                            <div><b>Malzeme / miktar:</b> {message.action.itemCode} / {message.action.quantity}</div>
                                            <div><b>Depo:</b> {message.action.warehouse}</div>
                                        </>}
                                    </div>
                                    {['pending', 'error'].includes(message.action.status) && <div style={{ display: 'flex', gap: 7, marginTop: 10 }}>
                                        <button type="button" disabled={creatingMessageIndex !== null} onClick={() => message.action.type === 'create_item' ? confirmItemCreation(index, message.action) : message.action.type === 'create_transfer' ? confirmTransferCreation(index, message.action) : confirmMovementCreation(index, message.action)} style={{ padding: '7px 10px', border: 0, borderRadius: 6, background: '#15803d', color: '#fff', fontSize: 12, fontWeight: 600, cursor: creatingMessageIndex !== null ? 'wait' : 'pointer' }}>{message.action.status === 'error' ? 'Tekrar dene' : message.action.type === 'create_item' ? 'Malzemeyi oluştur' : message.action.type === 'create_transfer' ? 'Transferi kaydet' : 'Stok hareketini kaydet'}</button>
                                        <button type="button" disabled={creatingMessageIndex !== null} onClick={() => updateMessageAction(index, (current) => ({ ...current, status: 'cancelled' }))} style={{ padding: '7px 10px', border: '1px solid #cbd5e1', borderRadius: 6, background: '#fff', color: '#334155', fontSize: 12, cursor: 'pointer' }}>Vazgeç</button>
                                    </div>}
                                    {message.action.status === 'saving' && <div style={{ marginTop: 8, color: '#475569', fontSize: 12 }}>İşlem kaydediliyor…</div>}
                                    {message.action.status === 'created' && <div style={{ marginTop: 8, color: '#166534', fontSize: 12 }}>{message.action.type === 'create_item' ? 'Malzeme kartı oluşturuldu.' : message.action.type === 'create_transfer' ? `Transfer kaydedildi${message.action.documentNo ? ` (${message.action.documentNo})` : ''}.` : `Stok hareketi kaydedildi${message.action.documentNo ? ` (${message.action.documentNo})` : ''}.`}</div>}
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
