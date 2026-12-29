# RTMPose Hand deneyi

SignTrain’in varsayılan takipçisi MediaPipe. RTMPose Hand ile RTMDet-nano Hand, uygulama dışında ONNX Runtime Web ile denendi.

## Modeller ve lisans durumu

- **RTMDet-nano Hand** tüm karede el kutusu adaylarını çıkarır. Denenen 320 × 320 ONNX sürümü NMS sonrası kutu ve skorları döndürdü. OpenMMLab, bu el detektörünün eğitiminde OneHand10K kullandığını belirtiyor. [OpenMMLab model listesi](https://github.com/open-mmlab/mmpose/blob/main/demo/docs/en/mmdet_modelzoo.md#hand-bounding-box-detection-models)
- **RTMPose-M Hand5** her el kutusundan ayrı 256 × 256 kırpım alır. Denenen SimCC modeli iki boyutta 21 eklemin dağılımını üretir. İki el tek batch olarak verilebilir. [MMPose el demosu](https://github.com/open-mmlab/mmpose/blob/main/demo/docs/en/2d_hand_demo.md) · [Denenen ONNX arşivleri](https://github.com/Tau-J/rtmlib/blob/main/rtmlib/tools/solution/hand.py)
- ONNX Runtime MIT, MMPose kaynak kodu Apache-2.0 lisanslı. Denenen OpenMMLab arşivlerinde ağırlıklara ait lisans dosyası bulunmadı. Bu iki model dosyasının yeniden dağıtım koşulları doğrulanamadığı için ağırlıklar uygulama paketine alınmadı. OpenGraph Labs, kendi RTMPose-M el ağırlıklarını Apache-2.0 ile yayımlıyor. Bu aday PyTorch biçiminde ve ayrı bir el detektörü gerektiriyor. [ONNX Runtime lisansı](https://github.com/microsoft/onnxruntime/blob/main/LICENSE) · [MMPose kaynak lisansı](https://github.com/open-mmlab/mmpose/blob/main/LICENSE) · [OpenGraph Labs model kartı](https://huggingface.co/OpenGraphLabs/hand21-rtmpose-m-256)

Tarayıcı entegrasyonunda Worker, skor eşiği uygulayıp en fazla iki el kutusu tutabilir. Her kutudan model yapılandırmasına uygun kırpım alınır. SimCC sonuçları ters dönüşümle özgün kareye taşınır. Takip kimliği kutu ve eklem sürekliliğiyle korunur. SignTrain’e aynı kare koordinatlarında 21 nokta ve güvenilirlik bilgisi verilir. Bu modeller 2B noktalar çıkarır. Dünya koordinatları isteyen kişisel referans karşılaştırması için ayrı bir çözüm gerekir. Kare aktarımı ve çıkarım cihaz içinde kalabilir. [ONNX Runtime Web dağıtım kılavuzu](https://onnxruntime.ai/docs/tutorials/web/deploy.html)

## Çalıştırılan ölçüm

Node 24 üzerinde `onnxruntime-web@1.31.1` ve tek iş parçacıklı WASM kullanıldı. Her aşamada üç ısınma ve 12 ölçüm çalıştırıldı. Girdiler sıfır değerli sentetik tensörlerdi. Süreler yalnızca çıkarım çağrısını kapsıyor.

| Aşama                                      | Çıkış                           | Medyan |    P95 |
| ------------------------------------------ | ------------------------------- | -----: | -----: |
| RTMDet-nano Hand, tam kare tensörü         | Kutu ve etiket                  |  32 ms |  32 ms |
| RTMPose Hand, bir el kırpımı               | İki adet `[1, 21, 512]` tensörü | 133 ms | 136 ms |
| RTMPose Hand, iki el kırpımı aynı batch’te | İki adet `[2, 21, 512]` tensörü | 279 ms | 542 ms |

Projede izinli test klibi bulunmadı. Bu ölçüm grafikleri yerel WASM ile çalıştırmayı doğruluyor. Tarayıcı gecikmesi, takip kaybı ve yanlış harf oranı için iki takipçiye ait karşılaştırmalı ölçüm henüz yok. Varsayılanı değiştirmek için yeterli kanıt oluşmadı.

## Canlı karşılaştırma

İki takipçi için aynı cihazda, aynı çözünürlükte ve aynı izinli klipte eş kareleri kullan. İlk model yükleme süresini ayrıştır. Kare başına toplam süreye kutulama, kırpma, eklem çıkarımı ve harf geri bildirimi dahil olsun.

| Senaryo                         | Kaydet                                                            |
| ------------------------------- | ----------------------------------------------------------------- |
| A ve B sırasında eller örtüşür  | El sayısının düştüğü kareler, rol değişimi ve yanlış harf         |
| D’de iki el birlikte            | Dikey işaret parmağı ve C kavisinin noktaları, D tahmini          |
| C ile noktasız I arasında geçiş | Başparmağın ve işaret parmağının izlendiği kareler, C/I karışması |

Eklem çizgileri doğru yerlerdeyken harf yanlışsa kareyi harf kuralına karşı incele. Eklem noktaları kaybolduysa veya diğer ele sıçradıysa takip hatası olarak say. İlk denemede bu kontroller MediaPipe ile yapılabilir. Karşılaştırmanın ikinci yarısı için RTMPose’un yerel takipçi bağdaştırıcısı ve kullanılacak model ağırlıklarının dağıtım koşulları bekliyor.
