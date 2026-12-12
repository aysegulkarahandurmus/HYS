# HYS ERP Yapay Zekâ Asistanı Tasarımı

## Amaç ve kapsam

Asistan, yetkili kullanıcının HYS ERP kayıtları hakkında Türkçe soru sorup anlaşılır, kaynağı gösterilen özetler almasını sağlar. İlk sürüm salt okunur olmalıdır. Kayıt ekleme, düzenleme, stok hareketi oluşturma, hakediş onaylama veya silme işlemlerini model doğrudan yapmamalıdır.

## Kullanıcı deneyimi

- Asistan menüden açılır; örnek sorular malzeme/stok, demirbaş/zimmet ve sözleşme/hakediş alanlarını kapsar.
- Kullanıcı soru yazabilir ve ilgili veri kapsamını (modül, tarih aralığı, depo/sözleşme gibi) belirtebilir.
- Yanıt, kısa sonuç, kullanılan kapsam ve kaynak kayıt bağlantılarıyla sunulur. Toplamlar gibi hesaplamalar modelin metin üretimine bırakılmayıp API/SQL uygulama katmanında hesaplanır.
- Veri bulunamadığında veya kapsam belirsiz olduğunda asistan bunu belirtir ve netleştirme ister.
- UI prototipi sağlayıcı bağlı olmadığını açıkça gösterir; sahte AI yanıtı üretmez.

## Önerilen mimari

1. React istemcisi yalnızca HYS API'sine istek gönderir; sağlayıcı anahtarı tarayıcıya verilmez.
2. `AiAssistantController` kullanıcının kimliğini ve izinlerini doğrular, istek başına uzunluk/kota sınırlarını uygular.
3. Uygulama katmanındaki izinli araçlar, sabit ve tipli sorgular sunar: stok özeti, stok hareket özeti, zimmet durumu, sözleşme ve hakediş özeti. Modelden SQL üretip çalıştırması istenmez.
4. Sağlayıcı bağımsız bir `IAiProvider` arayüzü ve sunucu yapılandırması kullanılır. Sağlayıcı/model seçimi kararlaştırılınca adaptör ve güvenli secret yönetimi eklenir.
5. Sağlayıcıya yalnızca soruyu yanıtlamak için gereken, kimliksizleştirilmiş/azaltılmış sonuç verisi aktarılır. Hassas alanlar ve kişisel veriler varsayılan olarak dışarı gönderilmez.

## Güvenlik ve doğruluk

- Her araç çağrısı API tarafında mevcut kullanıcı yetkisini ve kapsam filtresini uygular; modelin talimatı yetkiyi genişletemez.
- Parametreli sorgular ve sabit rapor uçları kullanılır; serbest SQL, komut çalıştırma ve yazma araçları yoktur.
- Girdi boyutu, istek sıklığı ve çıktı boyutu sınırlanır. Hata/iz kayıtlarında sırlar ve gereksiz kişisel veri tutulmaz.
- Yanıt, kullanılan kaynakları ve hesaplanan dönem/filtreleri gösterir. Kritik kararlar için kullanıcı doğrulaması gerekir.
- Yapay zekâ çıktısı öneri/özet niteliğindedir; doğrulanmış iş kaydı veya muhasebe belgesi yerine geçmez.

## Karar bekleyenler ve uygulama sırası

1. Kurumun kabul ettiği sağlayıcı, bölge/veri aktarım koşulları ve bütçe belirlenir.
2. Kullanıcı girişi/yetkilendirme tamamlanır; asistan erişimi rol bazında tanımlanır.
3. Salt okunur rapor araçları ve kaynak kayıt bağlantıları API'de hazırlanır.
4. Sağlayıcı adaptörü, güvenli secret yönetimi, kota ve denetim kaydı eklenir.
5. Örnek sorular ve hatalı/belirsiz yanıt senaryoları kullanıcılarla doğrulanır; ardından canlı kullanım açılır.

Şu anki istemci ekranı yalnızca tasarım prototipidir; AI API'si veya sağlayıcı bağlantısı içermez.
