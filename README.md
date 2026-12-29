# SignTrain

SignTrain, Türk İşaret Dili (TİD) alfabesini kamerayla çalışmak için geliştirilmiş bir web uygulamasıdır. **Alfabe pratiği** seçili harf için geri bildirim verir. **Serbest tanıma**, harf seçmeden pratik yapmayı sağlar. Ana sayfadaki **Dersler** bağlantısından TİD kurs kataloğuna ulaşılır.

## Kamera ile pratik

**Alfabe** ekranında Türkçe alfabe sırasıyla 29 harf bulunur. Harf kartları kamera pratiğini doğrudan açar. **Önceki harf** ve **Sonraki harf** aynı ekranda çalışır ve açık kamera akışını korur. Pratik ekranında harfin notları ve [EGO Türk İşaret Dili Alfabesi](https://isaretdili.ego.gov.tr/turk-isaret-dili-alfabesi/) kaynağı bulunur.

Seçili harfin pratiğinde kamera çalışırken **Kamerayı durdur** düğmesi o anda açık olan harfi ve bitiş zamanını bu tarayıcıya kaydeder. **Pratik geçmişi** harf başına toplam oturum sayısını ve son çalışma tarihini gösterir. I ve İ ayrı harfler olarak kaydedilir.

**Serbest tanıma** güvenilir karelerden bir veya iki harf tahmini gösterebilir. Poz ayırt edilemediğinde **Harf belirlenemedi** mesajı görünür. Eller kadrajdan çıktığında tahmin ve hareket geçmişi sıfırlanır.

Açık avuç, yumruk ve **Kendi referansım** demoları `/pratik` adresindedir. Kendi pozunuzu kullanıyorsanız **Kamerayı başlat**, **Referans al** ve yeni bir pozla **Denemeyi karşılaştır** düğmelerini kullanın.

Kamera için HTTPS veya localhost ve tarayıcı izni gerekir. Kamera yalnızca **Kamerayı başlat** düğmesiyle açılır. Durdurunca veya sayfadan ayrılınca akış kapanır. Görüntü ve el noktaları tarayıcı içinde işlenir. Kişisel referans açık pratik sayfasının belleğinde tutulur. MediaPipe WASM dosyaları web uygulamasından gelir. Model dosyasının adresi `VITE_HAND_MODEL_URL` ile değiştirilebilir.

**Alfabe → A** görevinde bir elin işaret ve orta parmağını V şeklinde açın. Diğer elin işaret parmağını yatay olarak V’nin arasına getirin. Yakın poz yaklaşık yarım saniye sabit kaldığında uygulama geri bildirim verir. Kontrol, kamera görüntüsündeki konumları değerlendirir ve fiziksel temas hakkında bir sonuç vermez.

**A’ya benziyor**, iki güvenilir yaklaşım karesinden sonra bir el kısa süre örtüldüğünde gösterilen geçici tahmindir. İlk **Doğrulandı** için iki elin yerleşimi yeterince sabit ve güvenilir olmalıdır. Onaydan sonra kısa takip dalgalanmaları ekrandaki yazıyı hemen değiştirmez. Belirsizlik uzarsa, parmak açıklıktan çıkarsa veya iki el de kaybolursa geri bildirim güncellenir.

Ç, Ğ, İ, J, Ö, Ş, Ü ve Y görevleri başlangıç şekliyle hareketi ayrı değerlendirir. Şıklatma için başparmak ve parmak uçlarındaki görünür yakınlaşma ve ayrılma izlenir. Mikrofon kullanılmaz. M ve N tariflerinde belirtilmemiş ayrıntılar yüzünden yalnızca görülebilen adımlar için **Benziyor** gösterilir. R için P şekli ve ikinci işaret parmağının bu şekle görüntüdeki yakınlığı değerlendirilir.

[Afiş karşılaştırması](docs/tid-afis-karsilastirmasi.md) 29 çizimi yazılı tariflerle birlikte ele alır. [RTMPose deneyi](docs/rtmpose-hand-deneyi.md) alternatif el takibi ve yerel WASM ölçümlerini açıklar. Uygulama varsayılan olarak MediaPipe kullanır.

Geliştirme ekranındaki **Kamera performansı** paneli, başlatma düğmesinden önizlemenin arayüze işlendiği ana ve ilk el algılamasına kadar geçen süreyi gösterir. Model medyanı ve P95 hesabında ilk beş çıkarım atlanır. Geri bildirim gecikmesi, işlenen kare seçildiğinde başlar ve değişen metin arayüze işlendiğinde biter. Panel, işlemenin Worker’da mı yoksa ana iş parçacığında mı yapıldığını gösterir.

Önizlemede yeşil V rolünü, turuncu yatay işaret parmağı rolünü gösterir. Rolü henüz belirlenmemiş algılamalar açık mavi ve mor renkte çizilir. Geliştirme sunucusunda **A takibi · Geliştirme** paneli modelin el sayısını, eklem koordinatlarını, korunan rolleri ve konum kontrolünün sonucunu gösterir. Yatay yön, işaret parmağının köküyle orta ekleminden hesaplanır. V açıklığına giriş için parmak ucunun yanı sıra eklem çizgisinin içeride kaldığı bir bölüm aranır.

## Mimari

Proje npm workspaces kullanan modüler bir monolittir:

- `apps/web`: React, Vite, TypeScript ve Tailwind CSS arayüzü
- `apps/api`: Express, TypeScript, Prisma ve PostgreSQL API'si
- `docker-compose.yml`: Yerel PostgreSQL hizmeti

Tüm özellikler tek API içinde modüllere ayrılır. Böylece mikroservis operasyon yükü olmadan kod sınırları açık kalır.

## Gereksinimler

- Node.js 22.13+ veya 24 LTS
- npm 10 veya üzeri
- Docker Desktop ve Docker Compose

Windows PowerShell yürütme politikası `npm.ps1` çalıştırmayı engelliyorsa komutlarda `npm` yerine `npm.cmd` kullanılabilir.

## Kurulum

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm ci
docker compose up -d --wait postgres
npm run db:generate
npm run db:migrate:deploy
npm run db:seed
```

Geliştirme sunucularını birlikte çalıştırın:

```powershell
npm run dev
```

- Web: `http://localhost:5173`
- API: `http://localhost:4000`
- Sağlık kontrolü: `http://localhost:4000/api/v1/health`
- Diller: `http://localhost:4000/api/v1/languages`

## Kısa demo rotası

1. Yeni bir tarayıcı oturumunda ana sayfayı açın. **Alfabe pratiği** bağlantısını ve **Pratik geçmişi** ekranındaki boş durumu görün.
2. **Alfabe → A** yolunu izleyin. Pratik ekranında referans açıklamasını okuyun ve **Kamerayı başlat** düğmesini kullanın.
3. **Kamerayı durdur** düğmesine basıp **Pratik geçmişi** sayfasını açın. A için bir oturum ve son çalışma tarihi görünür.
4. Geçmişi yenileyin. Ana sayfaya dönüp **Pratiğe devam et** ile A harfine yeniden geçin.

Alfabe, kamera pratiği, serbest tanıma ve yerel geçmiş Express veya PostgreSQL bağlantısı olmadan kullanılabilir. Yalnız web uygulamasını çalıştırmak için `npm ci` ardından `npm run dev -w @signtrain/web` komutlarını kullanın. Ders kataloğu için API ve PostgreSQL gerekir.

## Veritabanı komutları

Yeni bir migration geliştirirken:

```powershell
npm run db:migrate -w @signtrain/api -- --name migration_adi
```

Mevcut migration dosyalarını uygulamak için:

```powershell
npm run db:migrate:deploy
```

Seed, TİD kaydını ekler. Geliştirme ortamında ayrıca gezinmeyi denemek için bir demo kurs, modül ve ders ekler. `upsert` sayesinde tekrar çalıştırılınca demo kayıtları çoğalmaz.

```powershell
npm run db:seed
```

## Kalite komutları

```powershell
npm run build
npm run typecheck
npm run lint
npm test
npm run format:check
```

API entegrasyon testleri Supertest ile HTTP katmanını PostgreSQL olmadan denetler. Web testleri 29 harfin doğrudan kamera pratiğine açıldığını, I ve İ’nin ayrı geçmişini ve kamera akışının harf geçişlerinde korunduğunu doğrular. Sentetik el noktalarıyla sabit ve hareketli harf kuralları, serbest tanıma ve takip kaybı da sınanır.

## Ortam değişkenleri

Kök dizindeki `.env.example` dosyası, yerel geliştirme değerlerini içerir. `.env` Git tarafından dışlanır. `VITE_` önekli ayarlar tarayıcıya açıktır.

| Değişken                                                             | Kullanım                                                                                                                                                                            |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_PORT` | Yerel PostgreSQL ayarları                                                                                                                                                           |
| `DATABASE_URL`                                                       | API ve Prisma bağlantısı                                                                                                                                                            |
| `NODE_ENV`, `API_PORT`, `CLIENT_ORIGIN`                              | API çalışma modu, portu ve CORS adresi                                                                                                                                              |
| `VITE_API_URL`                                                       | Web uygulamasının API adresi                                                                                                                                                        |
| `VITE_HAND_MODEL_URL`                                                | İsteğe bağlı MediaPipe Hand Landmarker model adresi. Varsayılan dosya Google’dan indirilir. Yerelde `apps/web/public/hand_landmarker.task` için `/hand_landmarker.task` kullanılır. |

## API cevapları

`GET /api/v1/health`

```json
{
  "status": "ok",
  "service": "signbridge-api",
  "timestamp": "2026-12-22T00:00:00.000Z"
}
```

`GET /api/v1/languages`

```json
{
  "data": [
    {
      "id": "uuid",
      "code": "TID",
      "name": "Türk İşaret Dili (TİD)",
      "isActive": true
    }
  ]
}
```

## Güncel sınırlar

Kamera geri bildirimi, kullanıcı tariflerini kamera görüntüsündeki eklem noktalarıyla karşılaştıran bir prototiptir. Örtüşmede parmakların derinlik sırası, fiziksel temas ve şıklatma sesi doğrulanamaz. Eşikler sentetik örneklerle sınanmıştır. Gerçek kamera, farklı açılar ve farklı kullanıcılar için canlı doğrulama gerekir. Geçmiş tarayıcıya ve site adresine bağlıdır. Kamera görüntüsü ve el noktaları kalıcı depolamaya yazılmaz. Hesap, bulut eşitlemesi ve quiz bu sürümün kapsamı dışındadır. Ders kataloğu salt okunurdur ve demo dersinde video bulunmaz.

## Katalog API'si

- `GET /api/v1/languages/TID/courses` aktif TİD kurslarını listeler.
- `GET /api/v1/courses/:courseId` kursu, modülleri ve dersleri sıralı döndürür.
- `GET /api/v1/lessons/:lessonId` ders detayını ve bağlı olduğu kursu döndürür.

Kurs ve ders bulunamazsa API `404` döndürür.

Dersin `resource` alanı, kaynak adı ve HTTPS adresi varsa `name`, `url` ve isteğe bağlı
`searchTerm` bilgilerini içerir. Kaynak yoksa değer `null` olur ve ders ekranında Kaynaklar
bölümü gösterilmez. Aranacak kelime girilmişse bağlantının yanında görünür.
