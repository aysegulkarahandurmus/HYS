import { apiFetch } from '../apiClient';
import { useEffect, useMemo, useRef, useState } from 'react';
import userGuide from '../data/userGuide.json';

const API_URL = 'https://localhost:7027/api/aiassistant';
const WAREHOUSES_URL = 'https://localhost:7027/api/warehouses';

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
        .filter(({ screen, alias }) => normalized.includes(alias) && permissions.includes(SCREEN_PERMISSIONS[screen.id]))
        .sort((left, right) => right.alias.length - left.alias.length)[0]?.screen || null;
};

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
        .replace(/\s+deposunu$/iu, ' deposu')
        .replace(/\s+depoyu$/iu, ' depo');
    if (!code || !name || name.length > 120 || code.length > 50) return { isCommand: true, action: null };
    return { isCommand: true, action: { type: 'create_warehouse', code, name, location: null, status: 'pending' } };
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
    const localCommandAvailable = Boolean(findNavigationCommand(draft, permissions) || parseWarehouseCreationCommand(draft).isCommand);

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
                    sourceType: 1,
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
                    Ücretsiz Gemini katmanında soru ve sorgu sonucu (malzeme kodu/adı, toplam stok) Google'a gönderilebilir ve ürün geliştirmede kullanılabilir. Gereksiz gizli/kişisel veri yazmayın. Asistan yalnızca stok özetini okur; kayıtları değiştirmez.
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
                                Açık olan <strong>{screenTitle || 'Ana Ekran'}</strong> ekranına göre yardımcı olabilirim. {permissions.includes('ai.stock.read') && permissions.includes('items.read') && permissions.includes('stock-movements.read') ? 'Rolünüz izin veriyorsa HYS stok özetini salt okunur sorgularım; başka kayıtları değiştirmem.' : 'Stok verileri yalnızca gerekli rol izinleri verilmiş kullanıcılara açılır.'}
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
                                    </div>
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
