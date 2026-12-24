# HYS AI Handoff / Devam Komutu

Bu dosyayi yeni bir yapay zeka oturumuna baslangic baglami olarak ver. Ilk olarak tum depoyu bastan tarama; once bu dosyayi, `git status --short`, ilgili ekran/API dosyalarini ve kullanici istegini oku. Mevcut yerel degisiklikleri koru; `reset`, `checkout`, stash silme veya kullanicidan izin almadan commit/push yapma. Istenen degisikligi mevcut HYS mimarisine gore tamamla, kucuk kapsamli testleri calistir ve sonucu dogrula.

## Push oncesi degisiklik ozeti

Her commit/push isleminden once bu bolume o commit'in kapsamini, degisen ana dosyalari, dogrulamayi ve bilinen kalan sinirlari ekle. Bir sonraki AI oturumunun git loguna degil bu dosyaya bakarak devam edebilmesi gerekir.

### 2026-12-24 - Finance modulu ve inceleme ajanı

- Commit: `87db1a2 feat: add finance features and review agent`
- Finance tanimlari, hareketleri ve kur oranlari icin backend controller, EF model/tablo, seeder, hesaplama servisi ve finans hareketleri ekrani eklendi.
- Backend kayitlari: `HYS/Controllers/Finance*Controller.cs`, `HYS/Models/Finance*.cs`, `HYS/Services/FinanceCalculationService.cs`, `HYS/Data/AppDbContext.cs`, `HYS/Data/FinanceDevelopmentSeeder.cs`.
- Istemci kayitlari: `hys.client/src/pages/FinanceMovementsPage.jsx`, `hys.client/src/App.jsx`, `hys.client/src/data/menuRegistry.js`, `hys.client/src/data/userGuide.json`.
- Finance line calculations support per-currency debit/credit totals, TRY/USD/HAS conversions, labor and stone formulas. Inventory writes require stock permissions and are included in the Finance save transaction.
- Yeni Copilot ozel ajanı: `.github/agents/review-agent-ClaudeFree.agent.md`.
- Yerel, henuz commit/push edilmemis Finance degisiklikleri: `HYS/Controllers/FinanceMovementsController.cs`, `HYS.Tests/RolePermissionTests.cs`, `HYS/Migrations/20261224043716_AddFinanceMovementSchema.cs`, migration designer'i ve `HYS/Migrations/AppDbContextModelSnapshot.cs`.
- Controller duzeltmesi, detay satirlarini hareketle iliskilendirip kaydetmeyi ve legacy ASPX'teki gibi USD/HAS toplamlarini hareketin kendi satirlarindan hesaplamayi saglar. Izin rotasi regresyon testi `FinanceMovementRoutesMapToRegisteredFinancePermissions` olarak eklendi.
- Dogrulama: .NET testleri 18/18, istemci lint ve production build basarili; EF migration scaffold edildi ve pending model degisikligi yok. Migration veritabanina uygulanmadi. Mevcut nullable/CA2024 ve client bundle boyutu uyarilari devam ediyor.
- Kullanici API'nin calismamasini istedi; port 7027 dinlemiyor. Kullanici istemedikce API'yi baslatma.

## Guncel devam noktasi

- Son gonderilen commit `87db1a2 feat: add finance features and review agent`; `master` baslangicta `origin/master` ile eslesiyordu.
- Kullanici SYS `Assets` ekranindaki "Asset" kavramini HYS'deki bakim yapilabilen varlik olarak acikladi. Her demirbas bakim gerektirmez; varlik kartindaki `RequiresMaintenance` alani bu ayrimi yapar.
- Commitlenen degisiklikler varlik kartina SYS VarlikListesi alanlarini ekler (kapi/plaka, sahip, sase/motor no, renk, sorumlu/telefon), bakim gerektiren varliklari Is Emri secim listesine sunar ve secilen varligin ayrintilarini formda gosterir.
- Is Emri icin gelistirme ortamina ozel, idempotent test verisi `HYS/Data/WorkOrderDevelopmentSeeder.cs` ile eklenir: durum, oncelik, tur, is tipi, bekleme nedeni icin birer tanim ve bir test varligi. Seeder yalnizca Development ortaminda cagrilir; production veritabanina test verisi eklenmez.
- SYS `Current` referansi incelendi ve kullanici temel Cari kartlari/tanimlari ile Varlik sahibinin Cari secilmesini kapsayan `core-with-asset-link` kapsamini secti. Bu kapsam `b63ff68` commit'iyle push edildi.
- Cari Tanimlari API'sindeki `current-definitions` yolunun tireli olmasi nedeniyle middleware izin eslemesi kaciriliyordu; `aa94e20` bu eslemeyi duzeltti ve regresyon testi ekledi.
- Kullanici referansi `D:\Visual Studio\SYS_20241211\SYS\SYS\Finance` klasorudur. ASPX ekran akislarini ve code-behind hesaplamalarini HYS'de yeniden uygula; legacy SQL/connection bilgilerini kopyalama.

## Aktif kullanici istegi ve devam noktasi

Kullanici Finans modulu icin adim adim onay istiyor; tum Finance ekranlarini bitirmeyi bekleme. Ilk onayli asama `FinansHareketleri.aspx` is akisidir: kullanici tam legacy hareket akisini (finans, stok, iscilik, tas ve doviz hesaplari) secmistir. Ilk HYS hareket ekrani ve API eklendi; simdi bu asamayi kullaniciya gosterip sonraki ekrana gecmeden onay bekle. Kullanici daha sonra Finance tanim tablolarini olusturup her tanim turune test verisi eklenmesini de istedi. Geliştirme seeder'i tanim turleri, test kurlari ve test cari/malzeme/kasa verilerini Development ortaminda idempotent ekler; tanim ekranlari henuz yapilmadi.

`D:\Visual Studio\SYS_20241211\SYS\SYS\WorkOrders\IsEmriListesi.aspx`

Ilgili eski kod-behind:

`D:\Visual Studio\SYS_20241211\SYS\SYS\WorkOrders\IsEmriListesi.aspx.cs`

Eski ASP.NET Web Forms/DevExpress kodunu kopyalama. Yalnizca is akisini ve alanlari referans al; React + ASP.NET Core + EF Core deseninde uygula. Eski listede onemli gorunen alanlar: is emri no, tur, is tipi, oncelik, durum, sevkiyat/arıza tarih-saatleri, fis turu, cikis ambari, cari, arac/plaka, motor/sase no, KM, talep eden/sorumlu, aciklama, planlanan baslangic/bitis, yapilan isler. Is emri detayinda malzeme ve servis/iscilik satirlari da eski sistemde var; bunlarin API/veri baglantilari HYS'de henüz tamamlanmadi.

Kullanici acikca bu asamada **stok dusumu ve maliyet hesaplamasi yapilmamasini** secti. Bunlar sonraki asamaya birakilmali. Ayri yetkiler tanimlandi: `work-orders.material-issue` ve `work-orders.cost.read`. Su an bunlar sadece izin katalogu/middleware ve ekrandaki yetki farkindaligi icin hazirliktir; malzeme cikis endpoint'i, maliyet endpoint'i, stok hareketi olusturma veya maliyet hesabi varmis gibi davranma. Maliyet API'si henuz yoktur; izin olmayan kullaniciya maliyet verisi donulmemelidir.

## Depo ve yerel durum

- Depo: `durmusmuammer/HYS`, calisma klasoru `C:\Users\MUAMMER\orca\projects\Home`.
- Aktif dal `master`; son push `87db1a2` commit'idir (`feat: add finance features and review agent`). Mevcut local degisiklikler commitlenmemistir.
- Ilk Is Emri degisiklikleri `8e1dd57`, Assets/varlik gelistirmeleri `2122850`, Cari gelistirmeleri `b63ff68` ve izin duzeltmesi `aa94e20` commit'leriyle push edildi. Sonraki degisiklikleri kullanici ayrica istemedikce commit/push etme.
- Guncel upstream ile eski degisiklikler stash uzerinden birlestirildi. `stash@{0}` girdisi guvenlik icin hala duruyor; incelemeden silme ya da yeniden pop etme. `App.jsx` conflict'i cozuldu ve merge marker kalmadigi dogrulandi.
- Yerel migration otomasyonu `scripts/migrate.ps1` ile calistirildi. Yerel DB'ye Is Emri, `AddAssetMaintenanceFields`, `AddCurrentsAndAssetOwners` ve `AddCurrentSection` migration'lari uygulandi; Development ortaminda Is Emri tanimlari ve test varligi otomatik eklenir. Baglanti bilgisini user secrets/ignored config'de tut; hicbir zaman repoya yazma.
- Finance icin .NET testleri (18/18), `npm.cmd run lint`, `npm.cmd run build` basarili; `dotnet ef migrations has-pending-model-changes` migration scaffold sonrasi temiz. Migration uygulanmadi. Uyarilar: AdminController nullable, DataImportController CA2024 ve Vite bundle boyutu.
- API `https://localhost:7027` kapali (port dinlemiyor); onceki kullanici istegine gore yeniden baslatma.
- Yerel degisiklikler: Finance controller duzeltmesi, Finance middleware regresyon testi, yeni Finance migration/designer/snapshot ve bu handoff guncellemesi. Finance backend/frontend/model/seeder/testlerinin buyuk kismi `87db1a2` commit'indedir; yalnizca mevcut diff'i inceleyip devam et.

## Simdiye kadar yapilan urun gelistirmeleri

1. Is Emri tanimlari eklendi: durum, oncelik, tur, is tipi, bekleme nedeni. API, EF tablo/migration'i, permission middleware/catalog kayitlari, menu ve kullanim kilavuzu eklendi.
2. Is Emri ana ekraninin ilk surumu eklendi. Kayit listesi, arama, siralama, sayfalama/gruplama, Excel export yetkisi; yeni kayit/duzenleme formu; demirbas, durum, oncelik, tur, is tipi, bekleme nedeni, aciklama ve talep/plan tarihleri vardir.
3. API `GET api/work-orders`, `GET api/work-orders/lookups`, `POST api/work-orders`, `PUT api/work-orders/{id}` olarak uygulanmistir. Lookup verileri aktif tanim ve demirbaslardan gelir; temel alan dogrulamalari vardir.
4. Is emri ana sayfasi `hys.client/src/pages/WorkOrdersPage.jsx`; API `HYS/Controllers/WorkOrdersController.cs`; entity `HYS/Models/WorkOrder.cs`; model konfigurasyonu `HYS/Data/AppDbContext.cs`; ana menu kaydi `hys.client/src/data/menuRegistry.js`.
5. Ana ekran route'u merkezi menu registry'den cikarilmalidir. Menu/AI navigasyonunda ayri bir ikinci menu veya permission listesi olusturma. Yeni sayfa AI navigasyonunda da gorunmuyorsa menuRegistry ve mevcut assistant intent testlerini incele.
6. Arayuz standardi `docs/ui-standards.md` icindedir. Liste ekranlari `hys.client/src/pages/ItemsPage.jsx` referansina uyar; var olan ortak tablolar/hooks ve `ScreenFrame` kullanilir. Icerik davranisi ozel olabilir, tema/typography tutarli kalmali.
7. Onceki commit'lerde auth, rol/izin sistemi, audit, AI intent/navigation, mobil uyumluluk ve UI standardizasyonu gelistirildi. Son cekilen `0b8f541` birden cok rol, AI ekran navigasyonu ve mobil UI/permission diagnostics duzeltmeleri icerir; bu altyapiyi koru.
8. Cari modulu `HYS/Controllers/CurrentsController.cs`, `CurrentDefinitionsController.cs`, `HYS/Models/CurrentAccount.cs`, `CurrentDefinition.cs`, `hys.client/src/pages/CurrentsPage.jsx` ve `CurrentDefinitionsPage.jsx` dosyalarindadir. Sabit varliktaki `CurrentId` nullable'dir; `OwnerName` metni eski kayitlar icin korunur. Varlik seciminde Cari aramasi `currents.read` iznine baglidir. Cari tanimlari tip, kategori, odeme yontemi ve odeme vadesini kapsar; kartta vergi/iletisim/adres/sorumlu/Kisim/aktif alanlari bulunur. Yeni bir kapsam eklemeden once mevcut API izinlerini ve migration'lari incele.
9. `current-definitions` endpoint yolu tireli oldugundan `PermissionMiddleware` bu route'u `currents` izniyle eslemelidir; regresyon testi `HYS.Tests/RolePermissionTests.cs` icindedir. Test projesi ASP.NET Core middleware'i dogrudan test ettigi icin `Microsoft.AspNetCore.App` framework reference'i kullanir.
10. Finance ilk asamasi `HYS/Controllers/FinanceMovementsController.cs` ve `hys.client/src/pages/FinanceMovementsPage.jsx` dosyalarindadir. Hareket listesi, baslik/detay satirlari, cari bakiye, TRY/USD/HAS cevirisi, iscilik/tas hesaplamalari ve yetkiye bagli stok etkileri bulunur. Yeni migration `AddFinanceMovementSchema` scaffold edildi ancak uygulanmadi.

## Yetki modeli

- Modulu/menuyu gorme: `work-orders.menu`.
- Is emri listeleme: `work-orders.read`.
- Olusturma/duzenleme: `work-orders.create`, `work-orders.update`.
- Raporlama/gruplama ve disa aktarma/yazdirma: mevcut standart `work-orders.report`, `work-orders.export-*`, `work-orders.print` izinleri.
- Sonraki stok cikisi: `work-orders.material-issue` (hazirlik var, endpoint/stock movement davranisi yok).
- Sonraki maliyet goruntuleme: `work-orders.cost.read` (gercek maliyet verisi/API yok).
- API erisimini sadece React'te gizlemek yeterli degildir; `HYS/PermissionMiddleware.cs` sunucu tarafindaki zorunlu kontrol noktasi. Yeni maliyet veya malzeme cikis API'lerinde izin eslemesini ve testleri ekle.
- Finance ekran/API: `finance.menu`, `finance.read`, `finance.create`, `finance.update`; cari lookuplari icin ek `currents.read`, stok etkisi icin `stock-movements.read` ve `stock-movements.create` gerekir. Stok detaylari okuma izni yoksa DTO'da gizlenir; gizli stok satirlarini duzenleme engellenir.

## Mimari ve dosya haritasi

- `HYS/`: ana ASP.NET Core 10 API, SQL Server/EF Core, permission middleware ve migrations. `HYS.API/` ayri ornek hava durumu projesidir; ana uygulama degil.
- `hys.client/`: React 19 + Vite istemcisi.
- `hys.client/src/data/menuRegistry.js`: menu agaci, ekran ID/label/alias/permission ve favori/navigasyon katalogu icin tek kaynak.
- `hys.client/src/pages/ItemsPage.jsx`: operasyonel liste ekranlari icin gorunum referansi.
- `hys.client/src/components/`: ortak `SortableTh`, `PaginationBar`, `ColumnGroupingBar`, `GroupedTableRows`, `ColumnVisibilityMenu`, `ExcelExportButton`, `ScreenFrame`.
- `HYS/Security/EffectivePermissionResolver.cs`: rol/grup/kullanici etkili yetkileri; yeni permission'larin rol yonetimiyle uyumunu burada dogrula.
- `HYS/PermissionCatalog.cs`: izin kodlari ve kullaniciya gorunen adlari.
- `HYS/PermissionMiddleware.cs`: tum API endpoint izin eslemesi.
- `scripts/migrate.ps1`: yerel migration otomasyonu.

## Devam ederken yapilacaklar

1. `git status --short` ve `git diff`/`git diff --cached` ile tum mevcut yerel degisiklikleri oku; hicbirini atma.
2. Finance hareket ekrani kullaniciya sunulacak ilk onay asamasidir. Geri bildirim/onarimdan once ikinci Finance ekranina gecme; kullanici tum ekranlari beklememeyi acikca istedi.
3. SYS `FinansHareketleri.aspx.cs` ile alan/hesaplama eslesmesini gelistirme sirasinda dogrulamaya devam et. HYS header USD/HAS degerleri hareketin kendi satirlarindan hesaplanir; cari bakiye endpoint'i ise secilen tarihe kadar aktif hareketleri toplar.
4. Sonraki ayrik asamada Finance tanim ekranlarini yap ve her tanim turunde test kaydi oldugunu dogrula. Seeder Development-only ve idempotent kalmali.
5. `AddFinanceMovementSchema` scaffold edildi; veritabani migration'i uygulanmadi. Uygulamadan once yalnizca yerel konfigurasyonu kullandigini kontrol et ve API'yi kullanici istemedikce baslatma.
6. API build/test, client lint/build ve ilgili hedefli kontrolleri calistir; ilgisiz var olan uyarilari yeni hatalardan ayir.
7. Kullanici ayrica istemedikce commit/push etme. API'yi baslatma; test/ekran dogrulamasi icin kullanicidan onay bekle.

## Yerel calistirma

Bu repoda:

```powershell
dotnet run --project .\HYS\HYS.csproj --launch-profile https
```

Client:

```powershell
Set-Location .\hys.client
npm.cmd run dev
```

Migration:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\migrate.ps1
```

NPM komutlari `hys.client` dizinindeki `package.json` dosyasindan calisir; repository root'ta `npm run` calistirma.

## Git commit conventions

Kisa, eylem belirten Ingilizce commit mesaji kullan; commit gerekiyorsa su trailer'i ekle:

```text
Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>
```
