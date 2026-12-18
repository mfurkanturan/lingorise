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
