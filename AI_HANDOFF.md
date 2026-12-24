# HYS AI Handoff / Devam Komutu

Bu dosyayi yeni bir yapay zeka oturumuna baslangic baglami olarak ver. Ilk olarak tum depoyu bastan tarama; once bu dosyayi, `git status --short`, ilgili ekran/API dosyalarini ve kullanici istegini oku. Mevcut yerel degisiklikleri koru; `reset`, `checkout`, stash silme veya kullanicidan izin almadan commit/push yapma. Istenen degisikligi mevcut HYS mimarisine gore tamamla, kucuk kapsamli testleri calistir ve sonucu dogrula.

## Guncel devam noktasi

- Son gonderilen commit `aa94e20 Fix permission mapping for Cari definitions`; `master` dalinda `origin/master` ile eslesiyor.
- Kullanici SYS `Assets` ekranindaki "Asset" kavramini HYS'deki bakim yapilabilen varlik olarak acikladi. Her demirbas bakim gerektirmez; varlik kartindaki `RequiresMaintenance` alani bu ayrimi yapar.
- Commitlenen degisiklikler varlik kartina SYS VarlikListesi alanlarini ekler (kapi/plaka, sahip, sase/motor no, renk, sorumlu/telefon), bakim gerektiren varliklari Is Emri secim listesine sunar ve secilen varligin ayrintilarini formda gosterir.
- Is Emri icin gelistirme ortamina ozel, idempotent test verisi `HYS/Data/WorkOrderDevelopmentSeeder.cs` ile eklenir: durum, oncelik, tur, is tipi, bekleme nedeni icin birer tanim ve bir test varligi. Seeder yalnizca Development ortaminda cagrilir; production veritabanina test verisi eklenmez.
- SYS `Current` referansi incelendi ve kullanici temel Cari kartlari/tanimlari ile Varlik sahibinin Cari secilmesini kapsayan `core-with-asset-link` kapsamini secti. Bu kapsam `b63ff68` commit'iyle push edildi.
- Cari Tanimlari API'sindeki `current-definitions` yolunun tireli olmasi nedeniyle middleware izin eslemesi kaciriliyordu; `aa94e20` bu eslemeyi duzeltti ve regresyon testi ekledi.
- Kullanici sonraki referans olarak `D:\Visual Studio\SYS_20241211\SYS\SYS\Finance` klasorunu belirtti. Finance ASPX ekran yapisi kurulurken mevcut sayfa akislarini koru ve code-behind icindeki hesaplama kurallarini da inceleyip HYS'de yeniden uygula; kullanici bu noktayi ozellikle vurguladi.

## Aktif kullanici istegi ve devam noktasi

Is Emri modulu ve bakim varligi secimi `8e1dd57` ve `2122850` commit'leriyle; Cari kartlari/tanimlari ve Varlik sahibi Cari baglantisi `b63ff68`, Cari Tanimlari izin eslemesi duzeltmesi `aa94e20` commit'iyle push edildi. Cari kapsaminda tarihsel hareketler, dosyalar, servis/is turleri ve bakiye ekranlari yapilmadi. Bir sonraki is, SYS Finance referansini incelemek ve kullanici ile kapsam belirlemektir.

`D:\Visual Studio\SYS_20241211\SYS\SYS\WorkOrders\IsEmriListesi.aspx`

Ilgili eski kod-behind:

`D:\Visual Studio\SYS_20241211\SYS\SYS\WorkOrders\IsEmriListesi.aspx.cs`

Eski ASP.NET Web Forms/DevExpress kodunu kopyalama. Yalnizca is akisini ve alanlari referans al; React + ASP.NET Core + EF Core deseninde uygula. Eski listede onemli gorunen alanlar: is emri no, tur, is tipi, oncelik, durum, sevkiyat/arıza tarih-saatleri, fis turu, cikis ambari, cari, arac/plaka, motor/sase no, KM, talep eden/sorumlu, aciklama, planlanan baslangic/bitis, yapilan isler. Is emri detayinda malzeme ve servis/iscilik satirlari da eski sistemde var; bunlarin API/veri baglantilari HYS'de henüz tamamlanmadi.

Kullanici acikca bu asamada **stok dusumu ve maliyet hesaplamasi yapilmamasini** secti. Bunlar sonraki asamaya birakilmali. Ayri yetkiler tanimlandi: `work-orders.material-issue` ve `work-orders.cost.read`. Su an bunlar sadece izin katalogu/middleware ve ekrandaki yetki farkindaligi icin hazirliktir; malzeme cikis endpoint'i, maliyet endpoint'i, stok hareketi olusturma veya maliyet hesabi varmis gibi davranma. Maliyet API'si henuz yoktur; izin olmayan kullaniciya maliyet verisi donulmemelidir.

## Depo ve yerel durum

- Depo: `durmusmuammer/HYS`, calisma klasoru `C:\Users\MUAMMER\orca\projects\Home`.
- Aktif dal `master`; son push `aa94e20` commit'idir (`Fix permission mapping for Cari definitions`), `origin/master` ile eslesir.
- Ilk Is Emri degisiklikleri `8e1dd57`, Assets/varlik gelistirmeleri `2122850`, Cari gelistirmeleri `b63ff68` ve izin duzeltmesi `aa94e20` commit'leriyle push edildi. Sonraki degisiklikleri kullanici ayrica istemedikce commit/push etme.
- Guncel upstream ile eski degisiklikler stash uzerinden birlestirildi. `stash@{0}` girdisi guvenlik icin hala duruyor; incelemeden silme ya da yeniden pop etme. `App.jsx` conflict'i cozuldu ve merge marker kalmadigi dogrulandi.
- Yerel migration otomasyonu `scripts/migrate.ps1` ile calistirildi. Yerel DB'ye Is Emri, `AddAssetMaintenanceFields`, `AddCurrentsAndAssetOwners` ve `AddCurrentSection` migration'lari uygulandi; Development ortaminda Is Emri tanimlari ve test varligi otomatik eklenir. Baglanti bilgisini user secrets/ignored config'de tut; hicbir zaman repoya yazma.
- Cari degisiklikleri sonrasinda `dotnet build HYS\HYS.csproj --no-restore`, `dotnet ef migrations has-pending-model-changes --no-build`, .NET testleri (14/14), istemci lint/build ve testleri (8/8) basariliydi. Mevcut uyarilar: AdminController nullable uyarilari, DataImportController CA2024 ve React bundle buyukluk uyarisi. Referans commit 0b8f541'in coklu rol/permission ve mobil degisikliklerini geri alma.
- API `https://localhost:7027` adresinde calisiyor; kimlik dogrulamasiz Cari endpoint'i 401 donuyor. Baslamadan once portlari kontrol et; onceki surec durduysa yeniden baslat.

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

## Yetki modeli

- Modulu/menuyu gorme: `work-orders.menu`.
- Is emri listeleme: `work-orders.read`.
- Olusturma/duzenleme: `work-orders.create`, `work-orders.update`.
- Raporlama/gruplama ve disa aktarma/yazdirma: mevcut standart `work-orders.report`, `work-orders.export-*`, `work-orders.print` izinleri.
- Sonraki stok cikisi: `work-orders.material-issue` (hazirlik var, endpoint/stock movement davranisi yok).
- Sonraki maliyet goruntuleme: `work-orders.cost.read` (gercek maliyet verisi/API yok).
- API erisimini sadece React'te gizlemek yeterli degildir; `HYS/PermissionMiddleware.cs` sunucu tarafindaki zorunlu kontrol noktasi. Yeni maliyet veya malzeme cikis API'lerinde izin eslemesini ve testleri ekle.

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
2. Bir sonraki referans klasoru `D:\Visual Studio\SYS_20241211\SYS\SYS\Finance` olarak belirlendi. Finance ASPX dosyalarindaki ekran yapisini ve `.aspx.cs` code-behind dosyalarindaki hesaplamalari/kurallari inceleyip HYS'de yeniden uygula; mevcut finans/muhasebe benzeri modelleri ve API'leri de kontrol et. Eski ASP.NET/DevExpress kodunu, harici veritabani ayarlarini veya kimlik bilgilerini kopyalama.
3. Finance kapsaminda liste/form gerekiyorsa HYS ortak liste ve form standartlarini kullan; veri hacmi buyuyorsa server-side pagination ihtiyacini degerlendir.
4. Her yeni islev icin backend validasyonu, izin ve hata davranisini UI ile birlikte ele al. Maliyet ve stok islemlerini kullanici yeniden onaylamadan ekleme.
5. Migration'i `dotnet ef migrations list --project .\HYS\HYS.csproj` ve `dotnet ef migrations has-pending-model-changes --project .\HYS\HYS.csproj` ile incele. Migration uygulamadan once yalnizca yerel konfigurasyonu kullandigini kontrol et.
6. API build, client build ve ilgili hedefli lint/testleri calistir. Var olan ilgisiz uyarilari yeni hatalardan ayir.
7. Kullanici ayrica istemedikce commit/push etme; ilk olarak Orca/local test icin calisir halini goster ve kullanici geri bildirimini bekle.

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
