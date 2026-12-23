# HYS kullanıcı, yetki ve AI asistanı

## İlk kurulum ve oturum açma

Uygulama veritabanına ilk kullanıcı ve rol migration'ları uygulandıktan sonra oturum ekranı açılır. İlk çalıştırmada kullanıcı adı, ad soyad ve en az 10 karakterlik parola ile ilk yönetici oluşturulur. Kurulum API'de kullanıcı tablosu boşken yalnızca bir kez kabul edilir; sonraki kullanıcıları yönetici ekranından ekleyin. Kullanıcı parolaları PBKDF2-SHA256 ile tuzlu ve tekrarlı biçimde saklanır. Beş hatalı girişten sonra hesap 10 dakika bekletilir. Oturum anahtarı sunucunun Data Protection anahtarıyla korunur ve 8 saat sonra sona erer.

## Rol ve izin modeli

Kullanıcı bir role atanır. Yönetim ekranında roller için görüntüleme, oluşturma, düzenleme, silme ve özel işlem izinleri seçilebilir. İzinler her API çağrısında sunucuda veritabanından tekrar okunur. Menü öğelerinin gizlenmesi yalnızca kullanım kolaylığıdır; asıl denetim API middleware/controller katmanındadır. Bilinmeyen API rotaları varsayılan olarak reddedilir. Son etkin yönetici hesabının kapatılması veya yönetici izninin kaldırılması engellenir.

Örnek: malzeme kartı görüntüleme `items.read`; malzeme oluşturma `items.create`; hakediş onayı `progress-billings.approve` iznini gerektirir. Kişisel açılış sayfası, sık kullanılanlar ve kısayollar `UserId` ile kullanıcıya ayrılır. Eski kullanıcısız ayarlar, kullanıcı ilk kez açtığında o kullanıcıya kopyalanır.

## AI stok sorguları

Gemini Developer API ve `gemini-3.8-flash` kullanılır. Anahtar yalnızca HYS API sunucusundaki `Gemini:ApiKey` yapılandırmasında tutulur:

```powershell
dotnet user-secrets set "Gemini:ApiKey" "GOOGLE_AI_STUDIO_API_ANAHTARI" --project HYS
```

AI stok raporu için kullanıcının rolünde şu üç izin birlikte bulunmalıdır:

- `ai.stock.read` — AI stok özeti aracını kullanma
- `items.read` — malzeme kartlarını görüntüleme
- `stock-movements.read` — stok hareketlerini görüntüleme

İzin yoksa stok aracı Gemini'ye sunulmaz ve API tarafında da çağrı engellenir. İzin varsa model yalnızca sabit `get_stock_summary` aracını çalıştırabilir. HYS API EF Core ile aktif malzemeleri ve hareketleri okur, tüm depoların girişlerini eksi çıkışlarını hesaplar ve sınırlı özet döndürür. Serbest SQL ve yazma araçları yoktur. Rol izinleri her istekte yeniden yüklendiğinden değişiklik sonraki API isteğinde etkili olur.

Bu sürümde yetki modül/işlem düzeyindedir; depo veya satır bazlı veri kapsamı henüz yoktur. AI izni olan bir kullanıcı, malzeme ve hareket okuma izinleriyle tüm depoların toplam stok özetini sorgulayabilir. Depo bazlı kısıtlama gerekiyorsa bu yetki modeli genişletilmeden canlı kullanım açılmamalıdır.

## Ücretsiz Gemini veri paylaşımı

Ücretsiz Gemini katmanında soru ve içerik Google ürünlerini geliştirmek için kullanılabilir. Stok sorgusunda kullanıcının sorusu ve sonuçtaki malzeme kodu, adı, birimi ve stok seviyeleri Gemini'ye gönderilir. Panel bu akışı açıklar. Ekran açma ve depo oluşturma taslağı komutları tarayıcıda yerel eşleşir; depo kodu/adı Gemini'ye gönderilmez. Depo kaydı mevcut API'ye yalnızca kullanıcı onayıyla gönderilir.

Google'ın güncel veri koşullarını inceleyin; paylaşılmasına izin verilmeyen gerçek iş verilerini ücretsiz katmanla kullanmayın. Daha hassas veri için kurum koşullarını karşılayan sağlayıcı veya yerel model değerlendirilmelidir.

## AI ile kullanıcı ve yetki yönetimi

`users.manage` izni olan yönetici; bir kullanıcıya mevcut rolünden bağımsız olarak tekil izin ekleyip kaldırabilir, bir rol grubunun izinlerini değiştirebilir veya kullanıcıya mevcut bir rol atayabilir. Rol grubu, aynı `AppRole` kaydına bağlı kullanıcılardır. Grup izni o role bağlı herkesi etkiler; kullanıcıya özel istisna `AppUserPermissionOverrides` tablosunda tutulur. Aynı kullanıcı için özel izin, rolün varsayılan iznini geçersiz kılar.

AI komutları (ör. “Ayşe Yılmaz'a depo oluşturma yetkisi ver”, “Depo Sorumlusu rol grubundan malzeme silme yetkisini al”, “Ayşe Yılmaz'ı Depo Sorumlusu rolüne ata”) tarayıcıda yerel olarak hazırlanır. Hedef, izin/rol ve etkilenecek kullanıcı kapsamı onay kartında gösterilir. Yazma isteği yalnızca açık onaydan sonra mevcut Admin API'sine gönderilir; API `users.manage` iznini her istekte kontrol eder. Yönetim komutları ve hedef kayıt ayrıntıları Gemini'ye gönderilmez.

`Sistem Yöneticisi` rolünün izinleri AI ile de değiştirilemez ve bu role bağlı kullanıcı devre dışı bırakılamaz veya başka role taşınamaz. En az bir etkin kullanıcıda `users.manage` izni kalması API tarafından korunur. Etkili izinler her API isteğinde rol izinleri ile kullanıcı özel izinleri birleştirilerek hesaplanır; kullanıcı/rol değişikliği bir sonraki istekte geçerli olur.

## Mimari notlar

1. React API çağrılarına Bearer oturum anahtarını ekler. Anahtar `sessionStorage` içinde tutulur; Gemini anahtarı istemciye verilmez.
2. HYS API özel Data Protection tabanlı 8 saatlik Bearer oturumu doğrular; her istek kullanıcının etkinlik durumunu ve güncel rol izinlerini denetler.
3. Parolalar PBKDF2-SHA256, 310.000 iterasyon ve rastgele salt ile saklanır.
4. `PermissionMiddleware` API controller/HTTP işlemine göre izin kontrolü yapar. AI stok aracında üç izin ayrı olarak kontrol edilir.
5. Kullanıcı ve rol kayıtları `AppUsers`, `AppRoles`, `AppPermissions`, `AppRolePermissions` tablolarındadır. Şema değişiklikleri EF Core migration ile uygulanır.
6. Yerel geliştirmede `Program.cs` migration'ları otomatik uygular. Dağıtımda migration'ı kontrollü biçimde uygulayın; uygulama başlangıcında canlı şema değişikliğini otomatikleştirmeyin.
7. Ekran adları, menü hiyerarşisi ve ekran izinleri `hys.client/src/data/menuRegistry.js` içinde tanımlanır. AI ekran keşfi bu kaynaktan türetilir; yeni menü için ayrıca AI ekran kataloğu kaydı gerekmez. Türkçe normalizasyon, liste/tanım ifadelerinin ortak eşleştirilmesi ve belirsiz sonuçların açılmaması `hys.client/src/utils/assistantIntentResolver.js` içindedir.

## Elle doğrulama adımları

1. HYS API'yi başlatın; `AddUserRolesPermissions`, `AddUserScopedSettingsAndLoginLockout` ve `AddUserPermissionOverrides` migration'ları Development ortamında uygulanır.
2. İlk yönetici hesabını oluşturup giriş yapın. Sistem menüsünden kullanıcı/rol ekranının açıldığını doğrulayın.
3. Yeni bir test rolü oluşturun, yalnızca gerekli modül/işlem izinlerini verin ve bir kullanıcıyı o role atayın.
4. Yetkisiz modülün menüde görünmediğini ve API isteğinin 403 döndürdüğünü doğrulayın.
5. AI stok aracına üç izin verildiğinde “stoğu en yüksek olan malzeme hangisi?” sorusunu deneyin; izinlerden biri eksikse stok sorgusunun reddedildiğini doğrulayın.
6. Yönetici hesabıyla kullanıcıya özel izin verin, rol grubuna izin verin ve rol atama komutlarını onaylayın; normal kullanıcının yönetim API'sinden 403 aldığını, sistem yöneticisinin izinlerinin değişmediğini doğrulayın.
