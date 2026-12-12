import { useState } from 'react';

const SUGGESTIONS = [
    { icon: '📦', title: 'Kritik stoklar', prompt: 'Kritik stok seviyesinin altındaki malzemeleri özetle.' },
    { icon: '📈', title: 'Stok hareketi', prompt: 'Seçtiğim dönem için stok giriş ve çıkışlarını karşılaştır.' },
    { icon: '🏷️', title: 'Demirbaş zimmetleri', prompt: 'Zimmette olan demirbaşların durumunu özetle.' },
    { icon: '📑', title: 'Hakediş durumu', prompt: 'Taslak ve onaylanmış hakedişleri sözleşmeye göre özetle.' },
];

const panelStyle = {
    background: '#fff', border: '1px solid #e2e8f0', borderRadius: 12,
    boxShadow: '0 8px 28px #0f172a0a',
};

export default function AIAssistantPage() {
    const [prompt, setPrompt] = useState('');

    return (
        <main style={{ maxWidth: 1100, margin: '0 auto', padding: '28px 24px', color: '#0f172a' }}>
            <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, marginBottom: 24 }}>
                <div>
                    <div style={{ color: '#64748b', fontSize: 13, marginBottom: 5 }}>HYS ERP / Aktarım & Yapay Zeka</div>
                    <h1 style={{ margin: 0, fontSize: 26 }}>Yapay Zeka Asistanı</h1>
                    <p style={{ color: '#64748b', margin: '8px 0 0' }}>HYS kayıtlarını doğal dille sorgulamak ve açıklanabilir özetler almak için tasarlandı.</p>
                </div>
                <span style={{ padding: '7px 11px', borderRadius: 999, background: '#fff7ed', color: '#9a3412', fontSize: 13, whiteSpace: 'nowrap' }}>
                    ● Sağlayıcı bağlantısı bekleniyor
                </span>
            </header>

            <section style={{ ...panelStyle, padding: 22, marginBottom: 18 }}>
                <h2 style={{ fontSize: 17, margin: '0 0 6px' }}>Nasıl yardımcı olabilirim?</h2>
                <p style={{ color: '#64748b', fontSize: 14, margin: '0 0 16px' }}>Bir örnek seçin veya aşağıya sorunuzu yazın. Bu ekran tasarım aşamasındadır; yanıt üretmek için henüz AI sağlayıcısı bağlı değil.</p>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
                    {SUGGESTIONS.map((item) => (
                        <button key={item.title} type="button" onClick={() => setPrompt(item.prompt)} style={{ textAlign: 'left', padding: 13, border: '1px solid #e2e8f0', borderRadius: 9, background: '#fff', cursor: 'pointer' }}>
                            <span style={{ fontSize: 19, marginRight: 8 }}>{item.icon}</span><strong style={{ fontSize: 14 }}>{item.title}</strong>
                            <div style={{ color: '#64748b', fontSize: 12, margin: '7px 0 0 31px', lineHeight: 1.45 }}>{item.prompt}</div>
                        </button>
                    ))}
                </div>
                <label htmlFor="ai-prompt" style={{ display: 'block', fontWeight: 600, fontSize: 13, margin: '20px 0 7px' }}>Sorunuz</label>
                <textarea id="ai-prompt" value={prompt} onChange={(event) => setPrompt(event.target.value)} rows={3} placeholder="Örn. Bu ay en çok çıkışı yapılan malzemeler hangileri?" style={{ boxSizing: 'border-box', width: '100%', resize: 'vertical', padding: 12, border: '1px solid #cbd5e1', borderRadius: 8, font: 'inherit' }} />
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 10 }}>
                    <small style={{ color: '#64748b' }}>Yanıtlar yalnızca erişim yetkiniz olan HYS verileriyle sınırlandırılacak şekilde tasarlanıyor.</small>
                    <button type="button" disabled={!prompt.trim()} title="AI sağlayıcısı bağlandığında kullanılabilir" style={{ padding: '9px 16px', border: 0, borderRadius: 7, background: '#94a3b8', color: '#fff', fontWeight: 600, cursor: 'not-allowed', whiteSpace: 'nowrap' }}>Gönder</button>
                </div>
            </section>

            <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
                <article style={{ ...panelStyle, padding: 18 }}>
                    <h2 style={{ margin: '0 0 8px', fontSize: 15 }}>Kaynak gösterimi</h2>
                    <p style={{ color: '#64748b', margin: 0, fontSize: 13, lineHeight: 1.6 }}>Yanıt tasarımında kullanılan ekran, kayıt dönemi ve hesaplama özeti görünür olacak. Kaynağı doğrulanamayan bilgiler kesin sonuç gibi sunulmayacak.</p>
                </article>
                <article style={{ ...panelStyle, padding: 18 }}>
                    <h2 style={{ margin: '0 0 8px', fontSize: 15 }}>İşlem güvenliği</h2>
                    <p style={{ color: '#64748b', margin: 0, fontSize: 13, lineHeight: 1.6 }}>İlk sürüm salt okunur sorgulara odaklanacak. Kayıt oluşturma, değiştirme veya onaylama işlemleri asistan yanıtıyla otomatik yapılmayacak.</p>
                </article>
                <article style={{ ...panelStyle, padding: 18 }}>
                    <h2 style={{ margin: '0 0 8px', fontSize: 15 }}>Bağlantı durumu</h2>
                    <p style={{ color: '#64748b', margin: 0, fontSize: 13, lineHeight: 1.6 }}>Canlı kullanım için sağlayıcı seçimi, güvenli sunucu yapılandırması ve kullanıcı yetki denetimi gerekiyor. Tasarım notları proje dokümantasyonunda yer alıyor.</p>
                </article>
            </section>
        </main>
    );
}
