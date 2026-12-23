# HYS arayuz standardi

## Temel kural

`hys.client/src/pages/ItemsPage.jsx` veri listeleme ekranlari icin ana gorunum ve etkilesim referansidir. Yeni ekranlar farkli bir tema olusturmaz; bu ekrandaki yerlesim, renk paleti, yazi hiyerarsisi, bosluklar, tablo ve form davranislariyla uyumlu olur. Ekrana ozel islevler korunur, gereksiz stok veya hareket panelleri kopyalanmaz.

Bu standart tum HYS ekranlari icin gecerlidir; ItemsPage yalnizca gorsel referanstir ve kapsam disidir. Veri ekranlari disinda kalan giris, yapay zeka, yardim, ana ekran, guvenlik ve tercih ekranlari da ortak HYS yuzey, tipografi, form kontrolu, dugme ve durum gorunumlerini izler; kendilerine ozgu akislari ve bilgi duzenleri korunur.

## Veri listeleme ekranlari

- Beyaz icerik alani, tutarli sayfa bosluklari, baslik ve alt cizgi kullanilir.
- Yukleme, bos sonuc ve hata durumlari acik ve ayni gorunum dilinde gosterilir.
- Tablo ekranlarinda uygun oldugu olcude ortak `SortableTh`, `PaginationBar`, `ColumnGroupingBar`, `GroupedTableRows`, `ColumnVisibilityMenu`, `useTablePreferences` ve `useTableGrouping` araclari kullanilir.
- Kolon arama/filtreleme, siralama, sayfalama, secim ve disari aktarma yalnizca ekranin verisine ve yetkilerine uygun oldugunda eklenir.
- Kayit ekleme ve duzenleme formlari ortak modal ve form kontrol gorunumunu izler; alanlar ilgili ekranin ihtiyacina gore belirlenir.
- Aktif/pasif durumlari ortak rozet renkleriyle gosterilir. Kaydi silmek yerine pasife alma tercih edilir; silme gerekiyorsa ilgili is kurali uygulanir.
- Islem dugmeleri ve disari aktarma eylemleri hem arayuzde hem API yetkileriyle korunur.

## Ozel ekranlar

Giris, yapay zeka asistani, yardim ve ayarlar gibi tablo disi ekranlar kendi amacina uygun yerlesimi koruyabilir. Bunlar da HYS renk paleti, tipografi, dugme, form ve durum gorunumlerinden ayrilmaz.

## Is emri yetkileri

- Is emri malzeme cikisi `work-orders.material-issue` izniyle korunur; bu izin stok hareketini kendiliginden baslatmaz.
- Is emri maliyet alanlari `work-orders.cost.read` izni olmadan arayuzde gosterilmez ve API'den sunulmaz.
- Malzeme stok dusumu ve maliyet hesaplama, ilgili entegrasyon asamasi tamamlanana kadar gerceklesmez.
- Varlik/demirbas kartlarinda `Bakim gerektirir` secenegi acik olan kayitlar Is Emri varlik listesinde secilebilir; diger demirbaslar genel varlik listesinde kalir ancak Is Emri varligi olarak kullanilmaz.

## Gelistirme kontrol listesi

- `ItemsPage.jsx` ile karsilastir; yeni ve degistirilen ekranlarda farkli tema olusturma.
- Uygun ortak bileşen ve hook'lari yeniden kullan; ekranlar arasi ayni davranisi elle yeniden uygulama.
- Masaustu ve dar gorunumlerde tasma/yerlesimi kontrol et.
- Yukleme, hata, bos liste ve yetkisiz durumlarini kontrol et.
