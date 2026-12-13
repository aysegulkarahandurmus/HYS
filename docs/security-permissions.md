# HYS izin modeli ve API güvenliği

## Ekran ve işlem izinleri

İş izinleri kullanıcı rolleri ve kullanıcı/grup geçersiz kılmaları üzerinden birleştirilir. Sistem Yöneticisi rolü tam yetkilidir. `users.manage` tek başına diğer modül izinlerini vermez.

Operasyonel modüllerde izinler ayrıdır:

- `*.menu`: Uygulama menüsünde ekranı görme ve ekrandan açma
- `*.read`: API'den kayıtları listeleme/inceleme
- `*.create`, `*.update`, `*.delete`: API'deki kayıt değişiklikleri
- `*.report`, `*.print`, `*.export-excel`, `*.export-word`, `*.export-pdf`: Uygulamadaki ilgili rapor/çıktı eylemleri

API listeleme ve kayıt değişiklikleri sunucu tarafında `PermissionMiddleware` ile denetlenir. Menü, rapor ve dışa aktarma düğmeleri arayüzde ilgili izin olmadan gösterilmez/etkinleştirilmez. Dışa aktarma tarayıcıda üretildiği için bu izinler arayüz eylemlerini sınırlar; `*.read` izni olan kullanıcı, erişebildiği veriyi API istemcisiyle ayrıca işleyebilir. Bu nedenle hassas veri sınırı `*.read` iznidir.

## Token ve servis güvenliği

HYS şu anda JWT yerine ASP.NET Core Data Protection ile korunan opak Bearer oturumu kullanıyor. Oturum 8 saat geçerlidir; her API isteğinde kullanıcı veritabanından tekrar okunur, rol/grup izinleri güncel hesaplanır ve güvenlik sürümü kontrol edilir. Bu küçük, aynı uygulamanın kullandığı API için JWT zorunlu değildir.

Geliştirme API'sinde CORS yalnızca Vite `localhost:57383` adreslerine izin verir. Kimlik doğrulama, ilk yönetici kurulumu ve iki faktör doğrulaması IP başına 5 dakikada 10 isteğe sınırlandırılmıştır.

Yayın ortamına geçerken:

1. `Cors:AllowedOrigins` değerini yalnızca yayınlanan web uygulamasının tam HTTPS adresleriyle yapılandırın.
2. Veritabanı ve AI anahtarlarını `appsettings.json` veya Git'e koymayın; ortam değişkeni/secret store kullanın ve daha önce Git'e girmiş parolaları değiştirin.
3. ASP.NET Core Data Protection anahtarlarını kalıcı, erişimi sınırlandırılmış bir konumda saklayın; birden çok API örneğinde aynı anahtar halkasını paylaşın.
4. Dış istemcilere açılacaksa erişim belirteçlerini 10–15 dakikaya indirin ve iptal edilebilir, veritabanında yalnızca özeti saklanan, döndürülen refresh token ekleyin. Tarayıcı için refresh token `HttpOnly`, `Secure`, `SameSite` cookie içinde olmalı; cookie kullanımı CSRF koruması ve dar CORS allowlist'i gerektirir.
5. Kullanıcı oturumunu iptal eden parola, MFA, rol ve hesap durumu değişikliklerinin güvenlik sürümünü artırdığını koruyun.

Refresh token akışı henüz uygulanmadı. Mevcut 8 saatlik token davranışını değiştirmek tüm oturumları etkileyebileceğinden bu ayrı yayın güvenliği işi olarak tutuluyor.
