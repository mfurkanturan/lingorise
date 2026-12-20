# Bilinçli kararlar

"Yanlış gibi görünen ama bilerek böyle olan" şeyler. Aksi yönde değişiklik yapmadan önce buraya bak; karar değişirse bu dosyayı da güncelle.

| Karar | Neden | Nerede |
|---|---|---|
| `android/app/google-services.json` git'te tutulmaz | CI dosyayı `GOOGLE_SERVICES_JSON` repository variable'ından üretir | `.github/workflows/ci.yml`, `.gitignore` |
| `.env` git'te tutulmaz; yalnızca `.env.example` | Firebase client değerleri CI'da repository variable'lardan yazılır | `.github/workflows/ci.yml` |
| Firebase client config gizli değildir | Erişim kontrolü `firestore.rules` ile sağlanır | `firestore.rules` |
| `src/content`, boyut kurallarından muaftır | Paketlenmiş ders kataloğudur, mantık değil | `eslint.config.mjs` |
| `src/i18n` ve `src/content/{questions,vocabulary}` lint dışıdır | Büyük veri dosyaları | `eslint.config.mjs` |
| Lint ihlalleri baseline'da tutulur, toptan düzeltilmez | Yeni kod temiz yazılır, eski kod temizlik turlarında küçültülür | `docs/quality/rules.md` |
| Satır içi stil ve dil seçimi kuralı yalnızca sabit değerleri yakalar | Animasyon, hesaplanan ölçü ve veri alanı seçimi `StyleSheet` ya da i18n'e taşınamaz; ilk hâli bu doğru kodu da işaretliyordu (2026-12-18) | `eslint.config.mjs` |
| Release build debug keystore ile imzalanan derleme yalnızca CI derleme kontrolüdür | Dağıtılan build EAS `production` profilidir | `.github/workflows/ci.yml`, `eas.json` |
| Günlük pratik önce zamanı gelen tekrarları, sonra yeni kelimeleri sunar (2026-12-20) | 2026-08-26 kararı geri alındı. Aralıklı tekrar ustalığı ve tekrar görevini mümkün kılar. Yeni kelimeler yeterliyse tekrar payı en fazla %75’tir. Seviye geçişi sınavla belirlenir. | `src/application/sessionBuilder.ts`, `src/domain/practice/answer.ts` |
| Günlük pratikte tekrarlar ve yeni kelimeler dönüşümlü sunulur (2026-12-20, 2a) | Önceki %75 kararı yerine yeni kelime varken en fazla yarısı tekrar olur. Yalnız tekrar varsa boyutun yukarı yuvarlanmış yarısı kullanılır. En zayıf kelimeler seçilir, seçilenlerin en güçlüsüyle başlanır. İlk denemede hızlı ve ipucusuz doğru yanıtın ilk aralığı 7 gündür. Görev hedefi oturuma sığan kelime sayısıyla sınırlıdır. | `src/domain/practice/dailyPlan.ts`, `src/domain/review/spacedRepetition.ts` |
| Dört seçenekli sorular hatırlama geçmişine göre biçim değiştirir (2026-12-20, 2b) | İngilizceden Türkçeye, Türkçeden İngilizceye ve çevirili boşluk doldurma biçimleri sırayla sunulur. Üç ardışık hatada ipucu ve örnek açılır. Yeni kelime ve zamanı gelen tekrar kalmadığında ödül alınmamış denemeler erken sunulur. | `src/domain/practice/questionForms.ts`, `src/domain/practice/dailyPlan.ts` |
| Gün cihazın yerel gece yarısında değişir (2026-12-20) | Saat dilimi değişikliği veya UTC geçişi nedeniyle son etkinlik bir gün ilerideyse mevcut gün korunur. Seri ve ödüller ikinci kez verilmez, geçmiş taşınmaz. | `src/domain/calendar.ts`, `src/domain/sync/progressMerge.ts` |
| Seçenekler aynı soruya özgüdür ve anlam çakışmaları elenir (2026-12-20) | Derslerin dördüncü seçeneği iki dilde yazılır. Ortak karşılığı bulunan kelimeler birbirine çeldirici olmaz. Ayırt edici açıklaması olan dört çift yalnızca boşluk doldurma dışında kullanılabilir. Elle seçilen ters yön yeniden denemede korunur. | `src/domain/practice/distractors.ts`, `src/application/sessionRestoration.ts` |
| Anlam dili ayrı bir kullanıcı tercihidir (2026-12-20) | Eski profiller Türkçe karşılıkları korur. Yeni profillerde cihaz dili Türkçeyse iki tercih Türkçe, diğer durumlarda İngilizce başlar. Türkçe arayüz seçimi anlamları da Türkçeye, İngilizce anlam seçimi arayüzü de İngilizceye geçirir. İngilizce arayüz veya Türkçe anlam seçimi diğer tercihi korur. Her seçim tek işlemde kaydedilir. Eski ya da birleştirilmiş profillerde İngilizce anlamlar etkinse arayüz de İngilizce gösterilir. | `src/domain/practice/questionLanguage.ts`, `src/domain/sync/lastWriteWins.ts` |
